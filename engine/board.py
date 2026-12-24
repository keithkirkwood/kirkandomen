"""Pure board placement validation, legal move generation, and River setup."""

import random
from dataclasses import dataclass

from engine.tiles import (
    RIVER_LAKE_ID,
    RIVER_MIDDLE_IDS,
    RIVER_SPRING_ID,
    edge_at,
    encounter_trigger,
    get_tile_def,
)
from engine.types import (
    VALID_ROTATIONS,
    Coord,
    Direction,
    EdgeType,
    PlayerColor,
    TileDef,
    opposite_direction,
    orthogonal_neighbors,
    rotate_direction,
    step_coord,
)


@dataclass(frozen=True)
class PlacedTile:
    """Immutable state of a single tile placed on the map."""

    coord: Coord
    tile_id: str
    rotation: int
    river_index: int | None = None
    home_owner: PlayerColor | None = None
    has_bridge: bool = False
    is_depleted: bool = False
    settlement_owner: PlayerColor | None = None
    encounter_token: int | None = None
    encounter_revealed: bool = False


def board_map(board: tuple[PlacedTile, ...]) -> dict[Coord, PlacedTile]:
    """Index placed tiles by their grid coordinate.

    Args:
        board: Tuple of tiles currently placed on the map.

    Returns:
        Mapping from Coord to the PlacedTile occupying it.
    """
    return {tile.coord: tile for tile in board}


def _edges_match_neighbors(
    coord_map: dict[Coord, PlacedTile],
    tile_def: TileDef,
    coord: Coord,
    rotation: int,
) -> bool:
    neighbors = [
        (direction, coord_map[neighbor])
        for direction, neighbor in orthogonal_neighbors(coord)
        if neighbor in coord_map
    ]
    if not neighbors:
        return False
    return all(
        edge_at(tile_def, rotation, direction)
        == edge_at(
            get_tile_def(neighbor_tile.tile_id),
            neighbor_tile.rotation,
            opposite_direction(direction),
        )
        for direction, neighbor_tile in neighbors
    )


def can_place_tile(
    board: tuple[PlacedTile, ...],
    tile_def: TileDef,
    coord: Coord,
    rotation: int,
    *,
    blocked_encounter_coords: frozenset[Coord] = frozenset(),
) -> bool:
    """Return True if tile_def may legally be placed at coord with rotation.

    Args:
        board: Tuple of tiles currently placed on the map.
        tile_def: Definition of the tile to place.
        coord: Target grid coordinate.
        rotation: Clockwise rotation in degrees (0, 90, 180, or 270).
        blocked_encounter_coords: Coords that trigger tiles cannot touch orthogonally.

    Returns:
        True if the placement satisfies occupancy, adjacency, and edge rules.
    """
    if rotation not in VALID_ROTATIONS:
        return False
    coord_map = board_map(board)
    if coord in coord_map:
        return False
    if not _edges_match_neighbors(coord_map, tile_def, coord, rotation):
        return False
    return not (
        encounter_trigger(tile_def) is not None
        and any(
            neighbor in blocked_encounter_coords
            for _, neighbor in orthogonal_neighbors(coord)
        )
    )


def candidate_coords(board: tuple[PlacedTile, ...]) -> tuple[Coord, ...]:
    """Return empty coordinates orthogonally adjacent to the board, sorted cleanly.

    Args:
        board: Tuple of tiles currently placed on the map.

    Returns:
        Sorted tuple of unoccupied neighbor coordinates.
    """
    coord_map = board_map(board)
    candidates = {
        neighbor
        for tile in board
        for _, neighbor in orthogonal_neighbors(tile.coord)
        if neighbor not in coord_map
    }
    return tuple(sorted(candidates, key=lambda c: (c.y, c.x)))


def legal_placements(
    board: tuple[PlacedTile, ...],
    tile_def: TileDef,
    *,
    blocked_encounter_coords: frozenset[Coord] = frozenset(),
) -> tuple[tuple[Coord, int], ...]:
    """Return all legal (coord, rotation) placements for tile_def on board.

    Args:
        board: Tuple of tiles currently placed on the map.
        tile_def: Definition of the tile to place.
        blocked_encounter_coords: Coords that trigger tiles cannot touch orthogonally.

    Returns:
        Tuple of valid (Coord, rotation) pairs.
    """
    return tuple(
        (coord, rotation)
        for coord in candidate_coords(board)
        for rotation in VALID_ROTATIONS
        if can_place_tile(
            board,
            tile_def,
            coord,
            rotation,
            blocked_encounter_coords=blocked_encounter_coords,
        )
    )


def legal_home_placements(
    board: tuple[PlacedTile, ...],
    tile_def: TileDef,
) -> tuple[tuple[Coord, int], ...]:
    """Return legal home placements adjacent to River Tiles 1-6 and no other home.

    Args:
        board: Tuple of tiles currently placed on the map.
        tile_def: Monastery tile definition to place as a player home.

    Returns:
        Tuple of valid (Coord, rotation) pairs.
    """
    coord_map = board_map(board)
    home_coords = frozenset(tile.coord for tile in board if tile.home_owner is not None)
    spring_river_coords = frozenset(
        tile.coord
        for tile in board
        if tile.river_index is not None and 1 <= tile.river_index <= 6
    )

    def is_valid_home_coord(coord: Coord) -> bool:
        neighbors = [neighbor for _, neighbor in orthogonal_neighbors(coord)]
        touches_spring_half = any(n in spring_river_coords for n in neighbors)
        touches_home = any(n in home_coords for n in neighbors)
        return touches_spring_half and not touches_home

    return tuple(
        (coord, rotation)
        for coord in candidate_coords(board)
        if is_valid_home_coord(coord)
        for rotation in VALID_ROTATIONS
        if _edges_match_neighbors(coord_map, tile_def, coord, rotation)
    )


def _classify_turn(heading: Direction, exit_dir: Direction) -> str | None:
    if exit_dir == heading:
        return None
    if exit_dir == rotate_direction(heading, 90):
        return "right"
    if exit_dir == rotate_direction(heading, 270):
        return "left"
    return "uturn"


def _candidate_river_rotations(
    tile_def: TileDef,
    heading: Direction,
    last_turn: str | None,
) -> tuple[tuple[int, Direction, str | None], ...]:
    entry_dir = opposite_direction(heading)
    options: list[tuple[int, Direction, str | None]] = []
    for rotation in VALID_ROTATIONS:
        if edge_at(tile_def, rotation, entry_dir) != EdgeType.RIVER:
            continue
        exit_dirs = [
            direction
            for direction in Direction
            if direction != entry_dir
            and edge_at(tile_def, rotation, direction) == EdgeType.RIVER
        ]
        if len(exit_dirs) != 1:
            continue
        exit_dir = exit_dirs[0]
        turn = _classify_turn(heading, exit_dir)
        # Disallowing consecutive same-direction turns across straights keeps heading
        # in {N, E, S}, preventing both U-turns and self-intersection.
        if turn == "uturn" or (turn is not None and turn == last_turn):
            continue
        options.append((rotation, exit_dir, turn))
    return tuple(options)


def generate_river(rng: random.Random) -> tuple[PlacedTile, ...]:
    """Generate a deterministic, non-intersecting 12-tile River (Tiles 1-12).

    Args:
        rng: Explicit random number generator for deterministic shuffling/turns.

    Returns:
        Ordered tuple of 12 PlacedTile objects from spring (1) to lake (12).
    """
    spring = PlacedTile(
        coord=Coord(0, 0),
        tile_id=RIVER_SPRING_ID,
        rotation=270,
        river_index=1,
    )
    middle_ids = rng.sample(RIVER_MIDDLE_IDS, len(RIVER_MIDDLE_IDS))

    placed: tuple[PlacedTile, ...] = (spring,)
    prev_coord = spring.coord
    heading = Direction.EAST
    last_turn: str | None = None

    for offset, tile_id in enumerate(middle_ids, start=2):
        tile_def = get_tile_def(tile_id)
        options = _candidate_river_rotations(tile_def, heading, last_turn)
        rotation, next_heading, turn = rng.choice(options)
        next_coord = step_coord(prev_coord, heading)
        placed = (
            *placed,
            PlacedTile(
                coord=next_coord,
                tile_id=tile_id,
                rotation=rotation,
                river_index=offset,
            ),
        )
        prev_coord = next_coord
        heading = next_heading
        if turn is not None:
            last_turn = turn

    lake_def = get_tile_def(RIVER_LAKE_ID)
    lake_entry = opposite_direction(heading)
    lake_rotation = next(
        rotation
        for rotation in VALID_ROTATIONS
        if edge_at(lake_def, rotation, lake_entry) == EdgeType.RIVER
    )
    lake = PlacedTile(
        coord=step_coord(prev_coord, heading),
        tile_id=RIVER_LAKE_ID,
        rotation=lake_rotation,
        river_index=12,
    )
    return (*placed, lake)
