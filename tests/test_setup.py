from dataclasses import replace

import pytest

from engine.actions import place_offer_tile
from engine.config import GameConfig
from engine.serialization import state_from_dict, state_to_dict
from engine.setup import legal_placements_for_offer, new_game
from engine.tiles import encounter_trigger, get_tile_def
from engine.types import Coord, GamePhase, orthogonal_neighbors


@pytest.mark.parametrize(
    ("player_count", "expected_total_stack"),
    [(2, 28), (3, 36), (4, 44)],
)
def test_new_game_setup_invariants(
    player_count: int,
    expected_total_stack: int,
) -> None:
    config = GameConfig(player_count=player_count, seed=12345)
    state = new_game(config)

    assert state.phase == GamePhase.START_OF_ROUND
    assert len(state.players) == player_count
    assert len(state.tile_offer) == 3
    assert len(state.tile_offer) + len(state.tile_stack) == expected_total_stack
    assert len(state.objective_tokens) == player_count
    assert all(
        token.is_sealed and not token.is_revealed for token in state.objective_tokens
    )
    assert len(state.encounter_pool) == 10
    assert len(state.dev_deck) == 12

    homes = [tile for tile in state.board if tile.home_owner is not None]
    assert len(homes) == player_count
    home_coords = {tile.coord for tile in homes}
    for home in homes:
        assert all(
            neighbor not in home_coords
            for _, neighbor in orthogonal_neighbors(home.coord)
        )

    all_stack_ids = (*state.tile_offer, *state.tile_stack)
    remaining_monasteries = [
        tid for tid in all_stack_ids if get_tile_def(tid).has_monastery
    ]
    assert len(remaining_monasteries) == 6 - player_count

    lake = next(tile for tile in state.board if tile.river_index == 12)
    assert state.robber_coord == lake.coord


def test_difficulty_knobs_apply() -> None:
    config = GameConfig(
        player_count=2,
        seed=99,
        extra_objective_token=True,
        small_tile_stack=True,
        starting_dev_card=True,
    )
    state = new_game(config)
    assert len(state.objective_tokens) == 3
    assert len(state.tile_offer) + len(state.tile_stack) == 22
    assert all(len(player.dev_cards) == 1 for player in state.players)
    assert len(state.dev_deck) == 10


def test_deterministic_seed_and_round_trip_serialization() -> None:
    config = GameConfig(player_count=3, seed=2026)
    state_a = new_game(config)
    state_b = new_game(config)
    assert state_a == state_b

    encoded = state_to_dict(state_a)
    decoded = state_from_dict(encoded)
    assert decoded == state_a


def test_place_offer_tile_updates_state_and_spawns_token() -> None:
    state = replace(
        new_game(GameConfig(player_count=2, seed=77)),
        phase=GamePhase.EXPLORATION,
    )
    legal_by_offer = legal_placements_for_offer(state)
    offer_index = 0
    target_coord, target_rot = legal_by_offer[offer_index][0]
    tile_id = state.tile_offer[offer_index]
    expects_token = encounter_trigger(get_tile_def(tile_id)) is not None

    next_state = place_offer_tile(state, offer_index, target_coord, target_rot)
    assert len(next_state.board) == len(state.board) + 1
    assert len(next_state.tile_offer) == 3
    assert len(next_state.tile_stack) == len(state.tile_stack) - 1
    assert next_state.active_player_index == 1

    placed = next_state.board[-1]
    assert placed.coord == target_coord
    if expects_token:
        assert placed.encounter_token is not None
        assert placed.encounter_revealed is False
        assert len(next_state.encounter_pool) == len(state.encounter_pool) - 1
    else:
        assert placed.encounter_token is None
        assert len(next_state.encounter_pool) == len(state.encounter_pool)

    with pytest.raises(ValueError, match="Illegal placement"):
        place_offer_tile(next_state, 0, Coord(99, 99), 0)
