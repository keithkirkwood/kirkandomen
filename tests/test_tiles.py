import json
from collections import Counter
from pathlib import Path

import pytest

from engine.tiles import (
    BASE_TILE_COUNTS,
    RIVER_LAKE_ID,
    RIVER_MIDDLE_IDS,
    RIVER_SPRING_ID,
    TILE_REGISTRY,
    edge_at,
    encounter_trigger,
    get_tile_def,
    has_city,
    has_road,
    is_open_field,
    load_tile_dataset,
    rotated_edges,
)
from engine.types import Direction, EdgeType, EncounterTrigger


def test_river_tile_inventory() -> None:
    river_tiles = [tile for tile in TILE_REGISTRY.values() if tile.is_river]
    assert len(river_tiles) == 12
    assert len(RIVER_MIDDLE_IDS) == 10
    assert get_tile_def(RIVER_SPRING_ID).is_river
    assert get_tile_def(RIVER_LAKE_ID).is_river
    assert sum(has_road(tile) for tile in river_tiles) == 4
    assert sum(has_city(tile) for tile in river_tiles) == 3
    assert sum(tile.has_monastery for tile in river_tiles) == 1
    assert sum(tile.has_pennant for tile in river_tiles) == 0
    assert all(encounter_trigger(tile) is None for tile in river_tiles)


def test_base_tile_counts_and_aggregate_frequencies() -> None:
    assert len(BASE_TILE_COUNTS) == 24
    expanded = [
        get_tile_def(tile_id)
        for tile_id, count in BASE_TILE_COUNTS
        for _ in range(count)
    ]
    assert len(expanded) == 72

    assert sum(has_road(tile) for tile in expanded) == 45
    assert sum(has_city(tile) for tile in expanded) == 44
    assert sum(is_open_field(tile) for tile in expanded) == 28
    assert sum(has_city(tile) and not has_road(tile) for tile in expanded) == 23
    assert sum(has_city(tile) and has_road(tile) for tile in expanded) == 21
    assert sum(has_road(tile) and not has_city(tile) for tile in expanded) == 24
    assert sum(not has_city(tile) and not has_road(tile) for tile in expanded) == 4

    assert sum(tile.has_pennant for tile in expanded) == 10
    assert sum(tile.has_crossroads for tile in expanded) == 8
    assert sum(tile.has_monastery for tile in expanded) == 6
    assert sum(encounter_trigger(tile) is not None for tile in expanded) == 24

    edge_counts = Counter(edge for tile in expanded for edge in tile.edges)
    assert sum(edge_counts.values()) == 288
    assert edge_counts[EdgeType.FIELD] == 115
    assert edge_counts[EdgeType.ROAD] == 94
    assert edge_counts[EdgeType.CITY] == 79


def test_load_custom_tile_dataset(tmp_path: Path) -> None:
    custom = {
        "river_tiles": [
            {
                "tile_id": "spring",
                "name": "Spring",
                "role": "spring",
                "edges": "FFVF",
                "river_segments": [["S", "CENTER"]],
            },
            {
                "tile_id": "lake",
                "name": "Lake",
                "role": "lake",
                "edges": "VFFF",
                "river_segments": [["N", "CENTER"]],
            },
        ],
        "base_tiles": [
            {
                "tile_id": "road",
                "name": "Road",
                "edges": "RFRF",
                "qty": 3,
                "road_segments": [["N", "S"]],
            },
        ],
    }
    dataset_path = tmp_path / "custom.json"
    dataset_path.write_text(json.dumps(custom), encoding="utf-8")

    dataset = load_tile_dataset(dataset_path)
    assert dataset.river_spring_id == "spring"
    assert dataset.river_lake_id == "lake"
    assert dataset.river_middle_ids == ()
    assert dataset.base_tile_counts == (("road", 3),)
    assert len(dataset.registry) == 3

    custom["base_tiles"][0]["edges"] = "ZZZZ"
    dataset_path.write_text(json.dumps(custom), encoding="utf-8")
    with pytest.raises(ValueError, match="Invalid edge code character"):
        load_tile_dataset(dataset_path)


def test_rotated_edges_clockwise() -> None:
    spring = get_tile_def(RIVER_SPRING_ID)
    assert rotated_edges(spring, 0) == (
        EdgeType.FIELD,
        EdgeType.FIELD,
        EdgeType.RIVER,
        EdgeType.FIELD,
    )
    assert edge_at(spring, 90, Direction.WEST) == EdgeType.RIVER
    assert edge_at(spring, 180, Direction.NORTH) == EdgeType.RIVER
    assert edge_at(spring, 270, Direction.EAST) == EdgeType.RIVER

    tile_d = get_tile_def("base_d")
    assert rotated_edges(tile_d, 0) == (
        EdgeType.ROAD,
        EdgeType.CITY,
        EdgeType.ROAD,
        EdgeType.FIELD,
    )
    assert rotated_edges(tile_d, 90) == (
        EdgeType.FIELD,
        EdgeType.ROAD,
        EdgeType.CITY,
        EdgeType.ROAD,
    )
    assert rotated_edges(tile_d, 180) == (
        EdgeType.ROAD,
        EdgeType.FIELD,
        EdgeType.ROAD,
        EdgeType.CITY,
    )
    assert rotated_edges(tile_d, 270) == (
        EdgeType.CITY,
        EdgeType.ROAD,
        EdgeType.FIELD,
        EdgeType.ROAD,
    )


def test_invalid_rotation_raises() -> None:
    with pytest.raises(ValueError, match="Invalid rotation"):
        rotated_edges(get_tile_def("base_u"), 45)


def test_tile_feature_helpers() -> None:
    assert encounter_trigger(get_tile_def("base_a")) == EncounterTrigger.MONASTERY
    assert encounter_trigger(get_tile_def("base_c")) == EncounterTrigger.PENNANT
    assert encounter_trigger(get_tile_def("base_w")) == EncounterTrigger.CROSSROADS
    assert encounter_trigger(get_tile_def("base_u")) is None

    assert has_city(get_tile_def("base_d")) is True
    assert has_road(get_tile_def("base_d")) is True
    assert is_open_field(get_tile_def("base_d")) is False

    assert is_open_field(get_tile_def("base_u")) is True
    assert is_open_field(get_tile_def(RIVER_SPRING_ID)) is False
