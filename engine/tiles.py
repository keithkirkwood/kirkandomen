"""Data-driven River I and base Carcassonne tile loader and helpers."""

import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from types import MappingProxyType
from typing import Any

from engine.types import (
    DIRECTIONS,
    VALID_ROTATIONS,
    Direction,
    EdgeType,
    EncounterTrigger,
    ResourceType,
    TileDef,
    rotate_direction,
)

DEFAULT_TILES_PATH: Path = Path(__file__).resolve().parent / "data" / "tiles.json"


@dataclass(frozen=True)
class TileDataset:
    """Immutable collection of River and base Carcassonne tile definitions."""

    registry: Mapping[str, TileDef]
    base_tile_counts: tuple[tuple[str, int], ...]
    river_spring_id: str
    river_lake_id: str
    river_middle_ids: tuple[str, ...]


def _parse_edge_char(char: str) -> EdgeType:
    match char:
        case "F":
            return EdgeType.FIELD
        case "R":
            return EdgeType.ROAD
        case "C":
            return EdgeType.CITY
        case "V":
            return EdgeType.RIVER
        case _:
            msg = f"Invalid edge code character: {char!r}"
            raise ValueError(msg)


def _parse_edges(edge_code: str) -> tuple[EdgeType, EdgeType, EdgeType, EdgeType]:
    if len(edge_code) != 4:
        msg = f"Expected 4-character edge code (NESW), got {edge_code!r}"
        raise ValueError(msg)
    return (
        _parse_edge_char(edge_code[0]),
        _parse_edge_char(edge_code[1]),
        _parse_edge_char(edge_code[2]),
        _parse_edge_char(edge_code[3]),
    )


def _parse_city_groups(raw: list[list[str]]) -> tuple[tuple[Direction, ...], ...]:
    return tuple(tuple(Direction(item) for item in group) for group in raw)


def _parse_segments(raw: list[list[str]]) -> tuple[tuple[str, str], ...]:
    return tuple((str(pair[0]), str(pair[1])) for pair in raw)


def _parse_river_tile(entry: dict[str, Any]) -> tuple[TileDef, str]:
    role = str(entry["role"])
    if role not in {"spring", "lake", "middle"}:
        msg = f"Invalid river tile role {role!r} for {entry['tile_id']}"
        raise ValueError(msg)
    tile = TileDef(
        tile_id=str(entry["tile_id"]),
        name=str(entry["name"]),
        edges=_parse_edges(str(entry["edges"])),
        is_river=True,
        has_monastery=bool(entry.get("monastery", False)),
        has_printed_bridge=bool(entry.get("has_printed_bridge", False)),
        city_groups=_parse_city_groups(entry.get("city_groups", [])),
        road_segments=_parse_segments(entry.get("road_segments", [])),
        river_segments=_parse_segments(entry.get("river_segments", [])),
    )
    return tile, role


def _parse_base_tile(entry: dict[str, Any]) -> tuple[TileDef, int]:
    qty = int(entry["qty"])
    if qty <= 0:
        msg = f"Tile quantity must be positive for {entry['tile_id']}, got {qty}"
        raise ValueError(msg)
    tile = TileDef(
        tile_id=str(entry["tile_id"]),
        name=str(entry["name"]),
        edges=_parse_edges(str(entry["edges"])),
        has_monastery=bool(entry.get("monastery", False)),
        has_pennant=bool(entry.get("pennant", False)),
        has_crossroads=bool(entry.get("crossroads", False)),
        city_groups=_parse_city_groups(entry.get("city_groups", [])),
        road_segments=_parse_segments(entry.get("road_segments", [])),
    )
    return tile, qty


def load_tile_dataset(path: Path = DEFAULT_TILES_PATH) -> TileDataset:
    """Load and validate an immutable TileDataset from a JSON file.

    Args:
        path: Path to the tile dataset JSON file.

    Returns:
        Immutable TileDataset containing river and base tile definitions.

    Raises:
        ValueError: If the dataset has duplicate IDs or invalid river endpoints.
    """
    payload = json.loads(path.read_text(encoding="utf-8"))

    parsed_river = [_parse_river_tile(entry) for entry in payload["river_tiles"]]
    parsed_base = [_parse_base_tile(entry) for entry in payload["base_tiles"]]

    springs = [tile.tile_id for tile, role in parsed_river if role == "spring"]
    lakes = [tile.tile_id for tile, role in parsed_river if role == "lake"]
    middle_ids = tuple(tile.tile_id for tile, role in parsed_river if role == "middle")
    if len(springs) != 1 or len(lakes) != 1:
        msg = "Tile dataset must define exactly 1 spring and 1 lake river tile"
        raise ValueError(msg)

    all_tiles = [
        *(tile for tile, _ in parsed_river),
        *(tile for tile, _ in parsed_base),
    ]
    registry_dict = {tile.tile_id: tile for tile in all_tiles}
    if len(registry_dict) != len(all_tiles):
        msg = "Duplicate tile_id detected in tile dataset"
        raise ValueError(msg)

    base_counts = tuple((tile.tile_id, qty) for tile, qty in parsed_base)
    return TileDataset(
        registry=MappingProxyType(registry_dict),
        base_tile_counts=base_counts,
        river_spring_id=springs[0],
        river_lake_id=lakes[0],
        river_middle_ids=middle_ids,
    )


_DEFAULT_DATASET = load_tile_dataset()

RIVER_SPRING_ID: str = _DEFAULT_DATASET.river_spring_id
RIVER_LAKE_ID: str = _DEFAULT_DATASET.river_lake_id
RIVER_MIDDLE_IDS: tuple[str, ...] = _DEFAULT_DATASET.river_middle_ids
BASE_TILE_COUNTS: tuple[tuple[str, int], ...] = _DEFAULT_DATASET.base_tile_counts
TILE_REGISTRY: Mapping[str, TileDef] = _DEFAULT_DATASET.registry


def get_tile_def(tile_id: str) -> TileDef:
    """Look up a TileDef by its unique identifier.

    Args:
        tile_id: Unique tile identifier in the registry.

    Returns:
        Matching TileDef definition.

    Raises:
        KeyError: If tile_id is not present in TILE_REGISTRY.
    """
    if tile_id not in TILE_REGISTRY:
        msg = f"Unknown tile_id: {tile_id}"
        raise KeyError(msg)
    return TILE_REGISTRY[tile_id]


def rotated_edges(
    tile_def: TileDef,
    rotation: int,
) -> tuple[EdgeType, EdgeType, EdgeType, EdgeType]:
    """Return (N, E, S, W) edges after clockwise rotation by 0/90/180/270 degrees.

    Args:
        tile_def: Tile definition at rotation 0.
        rotation: Clockwise angle in degrees (0, 90, 180, or 270).

    Returns:
        Tuple of rotated edge types ordered (N, E, S, W).

    Raises:
        ValueError: If rotation is not one of 0, 90, 180, or 270.
    """
    if rotation not in VALID_ROTATIONS:
        msg = f"Invalid rotation {rotation}; expected one of {VALID_ROTATIONS}"
        raise ValueError(msg)
    steps = rotation // 90
    edges = tile_def.edges
    return (
        edges[(0 - steps) % 4],
        edges[(1 - steps) % 4],
        edges[(2 - steps) % 4],
        edges[(3 - steps) % 4],
    )


def edge_at(tile_def: TileDef, rotation: int, direction: Direction) -> EdgeType:
    """Return the edge type facing direction after rotating tile_def clockwise.

    Args:
        tile_def: Tile definition at rotation 0.
        rotation: Clockwise angle in degrees (0, 90, 180, or 270).
        direction: Cardinal side to inspect after rotation.

    Returns:
        EdgeType facing the given direction.
    """
    return rotated_edges(tile_def, rotation)[DIRECTIONS.index(direction)]


def encounter_trigger(tile_def: TileDef) -> EncounterTrigger | None:
    """Return the encounter trigger feature for a tile, or None if it has none.

    Args:
        tile_def: Tile definition to inspect.

    Returns:
        EncounterTrigger value for triggerable land tiles, otherwise None.
    """
    if tile_def.is_river:
        return None
    if tile_def.has_monastery:
        return EncounterTrigger.MONASTERY
    if tile_def.has_pennant:
        return EncounterTrigger.PENNANT
    if tile_def.has_crossroads:
        return EncounterTrigger.CROSSROADS
    return None


def has_city(tile_def: TileDef) -> bool:
    """Return True if the tile contains at least one city feature.

    Args:
        tile_def: Tile definition to inspect.

    Returns:
        True when city_groups is non-empty.
    """
    return bool(tile_def.city_groups)


def has_road(tile_def: TileDef) -> bool:
    """Return True if the tile contains at least one road feature.

    Args:
        tile_def: Tile definition to inspect.

    Returns:
        True when road_segments is non-empty.
    """
    return bool(tile_def.road_segments)


def is_open_field(tile_def: TileDef) -> bool:
    """Return True if the tile is a land tile without a city.

    Args:
        tile_def: Tile definition to inspect.

    Returns:
        True when the tile is neither a river tile nor contains a city.
    """
    return not tile_def.is_river and not has_city(tile_def)


def _rotate_endpoint(endpoint: str, rotation: int) -> str:
    if endpoint == "CENTER":
        return "CENTER"
    return rotate_direction(Direction(endpoint), rotation).value


def rotated_road_segments(
    tile_def: TileDef,
    rotation: int,
) -> tuple[tuple[str, str], ...]:
    """Return road segments rotated clockwise by 0/90/180/270 degrees."""
    if rotation not in VALID_ROTATIONS:
        msg = f"Invalid rotation {rotation}; expected one of {VALID_ROTATIONS}"
        raise ValueError(msg)
    return tuple(
        (_rotate_endpoint(start, rotation), _rotate_endpoint(end, rotation))
        for start, end in tile_def.road_segments
    )


def road_connects(
    tile_def: TileDef,
    rotation: int,
    dir_a: Direction,
    dir_b: Direction,
) -> bool:
    """Return True if dir_a and dir_b are connected by a road through tile_def."""
    segments = rotated_road_segments(tile_def, rotation)
    a, b = dir_a.value, dir_b.value
    if (a, b) in segments or (b, a) in segments:
        return True
    connected_to_center = {
        end if start == "CENTER" else start
        for start, end in segments
        if start == "CENTER" or end == "CENTER"
    }
    return a in connected_to_center and b in connected_to_center


def forage_options_for_tile(tile_def: TileDef) -> tuple[ResourceType, ...]:
    """Return the resource cards that may be foraged from a land tile."""
    if tile_def.is_river:
        return ()
    options: tuple[ResourceType, ...] = ()
    if is_open_field(tile_def):
        options = (*options, ResourceType.WOOL, ResourceType.GRAIN)
    if has_road(tile_def):
        options = (*options, ResourceType.LUMBER)
    if has_city(tile_def):
        options = (*options, ResourceType.BRICK, ResourceType.ORE)
    return options
