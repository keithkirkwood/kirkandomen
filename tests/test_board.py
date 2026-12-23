import itertools
import random

from engine.board import (
    PlacedTile,
    board_map,
    can_place_tile,
    generate_river,
    legal_home_placements,
    legal_placements,
)
from engine.tiles import (
    RIVER_LAKE_ID,
    RIVER_SPRING_ID,
    edge_at,
    get_tile_def,
)
from engine.types import (
    Coord,
    EdgeType,
    PlayerColor,
    opposite_direction,
    orthogonal_neighbors,
)


def test_generate_river_invariants_across_seeds() -> None:
    for seed in range(20):
        river = generate_river(random.Random(seed))  # noqa: S311
        assert len(river) == 12
        assert len({tile.coord for tile in river}) == 12
        assert river[0].tile_id == RIVER_SPRING_ID
        assert river[0].river_index == 1
        assert river[-1].tile_id == RIVER_LAKE_ID
        assert river[-1].river_index == 12

        for prev_tile, next_tile in itertools.pairwise(river):
            neighbors = {
                neighbor: direction
                for direction, neighbor in orthogonal_neighbors(prev_tile.coord)
            }
            assert next_tile.coord in neighbors
            step_dir = neighbors[next_tile.coord]
            prev_edge = edge_at(
                get_tile_def(prev_tile.tile_id),
                prev_tile.rotation,
                step_dir,
            )
            next_edge = edge_at(
                get_tile_def(next_tile.tile_id),
                next_tile.rotation,
                opposite_direction(step_dir),
            )
            assert prev_edge == EdgeType.RIVER
            assert next_edge == EdgeType.RIVER


def test_can_place_tile_edge_matching_and_river_rejection() -> None:
    board = (
        PlacedTile(
            coord=Coord(0, 0),
            tile_id=RIVER_SPRING_ID,
            rotation=270,
            river_index=1,
        ),
    )
    field_tile = get_tile_def("base_b")
    assert can_place_tile(board, field_tile, Coord(0, -1), 0) is True
    assert can_place_tile(board, field_tile, Coord(1, 0), 0) is False
    assert can_place_tile(board, field_tile, Coord(0, 0), 0) is False
    assert can_place_tile(board, field_tile, Coord(5, 5), 0) is False


def test_encounter_placement_restriction() -> None:
    board = (
        PlacedTile(coord=Coord(0, 0), tile_id="base_b", rotation=0),
        PlacedTile(coord=Coord(1, 0), tile_id="base_u", rotation=90),
    )
    blocked = frozenset({Coord(0, 0)})
    monastery = get_tile_def("base_b")
    road = get_tile_def("base_u")

    # (0, -1) touches blocked (0, 0), so trigger tile is forbidden but road is allowed.
    assert (
        can_place_tile(
            board,
            monastery,
            Coord(0, -1),
            0,
            blocked_encounter_coords=blocked,
        )
        is False
    )
    assert (
        can_place_tile(
            board,
            road,
            Coord(0, -1),
            90,
            blocked_encounter_coords=blocked,
        )
        is True
    )
    # (1, -1) only touches (1, 0), not blocked (0, 0).
    assert (
        can_place_tile(
            board,
            monastery,
            Coord(1, -1),
            0,
            blocked_encounter_coords=blocked,
        )
        is True
    )


def test_legal_placements_non_empty() -> None:
    river = generate_river(random.Random(42))  # noqa: S311
    road_tile = get_tile_def("base_u")
    spots = legal_placements(river, road_tile)
    assert len(spots) > 0
    assert all(can_place_tile(river, road_tile, c, r) for c, r in spots)


def test_legal_home_placements_spring_half_and_not_adjacent() -> None:
    river = generate_river(random.Random(7))  # noqa: S311
    monastery = get_tile_def("base_b")
    first_options = legal_home_placements(river, monastery)
    assert len(first_options) > 0

    first_coord, first_rot = first_options[0]
    river_lookup = board_map(river)
    adjacent_river_indices = {
        river_lookup[n].river_index
        for _, n in orthogonal_neighbors(first_coord)
        if n in river_lookup
    }
    assert any(idx is not None and 1 <= idx <= 6 for idx in adjacent_river_indices)

    with_home = (
        *river,
        PlacedTile(
            coord=first_coord,
            tile_id="base_b",
            rotation=first_rot,
            home_owner=PlayerColor.RED,
        ),
    )
    second_options = legal_home_placements(with_home, monastery)
    first_neighbors = {n for _, n in orthogonal_neighbors(first_coord)}
    assert all(coord not in first_neighbors for coord, _ in second_options)
