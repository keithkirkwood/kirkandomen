from dataclasses import replace

import pytest

from engine.actions import (
    channel_hexes,
    claim_resource_die,
    end_player_turn,
    fast_travel_player,
    forage_tile,
    legal_actions_summary,
    mend_meeple,
    move_player,
    place_offer_tile,
    recover_from_exhaustion,
    resolve_exhaustion_discard,
    resolve_robber_hazard,
    start_round,
    trade_resource,
)
from engine.board import (
    PlacedTile,
    legal_move_destinations,
    shortest_step_toward,
)
from engine.config import GameConfig
from engine.serialization import state_from_dict, state_to_dict
from engine.setup import GameState, HexState, ResourceDie, new_game
from engine.types import (
    Coord,
    GameOutcome,
    GamePhase,
    HexType,
    PlayerColor,
    ResourceType,
)


def _to_player_turns(seed: int = 42, *, faster_clock: bool = False) -> GameState:
    state = new_game(
        GameConfig(player_count=2, seed=seed, faster_clock=faster_clock),
    )
    state = start_round(state)
    while state.phase == GamePhase.ROBBER_HAZARD:
        idx = state.pending_hazard_players[0]
        p = state.players[idx]
        first_hex = next(h.hex_type for h in p.hexes if h.standing_meeples > 0)
        state = resolve_robber_hazard(state, idx, choice="fatigue", hex_type=first_hex)
    return replace(
        state,
        phase=GamePhase.PLAYER_TURNS,
        actions_remaining=2,
        turns_completed_this_round=0,
        active_player_index=state.first_player_index,
    )


def test_start_round_and_serialization_round_trip() -> None:
    state = new_game(GameConfig(player_count=2, seed=101))
    started = start_round(state)
    assert len(started.resource_dice) == 2
    assert started.last_robber_roll is not None
    assert started.rng_step == 1
    assert state_from_dict(state_to_dict(started)) == started


def test_shortest_step_toward_bfs() -> None:
    board = (
        PlacedTile(coord=Coord(0, 0), tile_id="base_b", rotation=0),
        PlacedTile(coord=Coord(1, 0), tile_id="base_b", rotation=0),
        PlacedTile(coord=Coord(2, 0), tile_id="base_b", rotation=0),
    )
    assert shortest_step_toward(board, Coord(0, 0), frozenset({Coord(2, 0)})) == Coord(
        1,
        0,
    )
    assert shortest_step_toward(board, Coord(0, 0), frozenset({Coord(0, 0)})) == Coord(
        0,
        0,
    )


def test_robber_hazard_exhaustion_and_recovery() -> None:
    base = new_game(GameConfig(player_count=2, seed=10))
    p0 = base.players[0]
    p0_near_exhaustion = replace(
        p0,
        hexes=(
            HexState(HexType.MOUNTAINS, standing_meeples=1, fatigued_meeples=0),
            HexState(HexType.FIELDS, standing_meeples=0, fatigued_meeples=1),
        ),
        resources=(
            ResourceType.LUMBER,
            ResourceType.BRICK,
            ResourceType.WOOL,
        ),
        coord=Coord(5, 5),
    )
    state = replace(
        base,
        phase=GamePhase.ROBBER_HAZARD,
        players=(p0_near_exhaustion, base.players[1]),
        pending_hazard_players=(0,),
        active_player_index=0,
    )
    after_fatigue = resolve_robber_hazard(
        state,
        0,
        choice="fatigue",
        hex_type=HexType.MOUNTAINS,
    )
    exhausted_p0 = after_fatigue.players[0]
    assert exhausted_p0.is_exhausted is True
    assert exhausted_p0.coord == exhausted_p0.home_coord
    assert exhausted_p0.pending_exhaustion_discard is True

    after_discard = resolve_exhaustion_discard(
        after_fatigue,
        0,
        (ResourceType.LUMBER,),
    )
    assert after_discard.phase == GamePhase.EXPLORATION
    assert len(after_discard.players[0].resources) == 2

    turn_state = replace(
        after_discard,
        phase=GamePhase.PLAYER_TURNS,
        active_player_index=0,
        actions_remaining=2,
    )
    with pytest.raises(ValueError, match="recover"):
        end_player_turn(turn_state)

    recovered = recover_from_exhaustion(turn_state, HexType.MOUNTAINS)
    assert recovered.players[0].is_exhausted is False
    assert recovered.active_player_index == 1
    assert recovered.actions_remaining == 2


def test_connected_road_two_step_move_and_river_bridge_cost() -> None:
    board = (
        PlacedTile(coord=Coord(0, 0), tile_id="base_u", rotation=90),
        PlacedTile(coord=Coord(1, 0), tile_id="base_u", rotation=90),
        PlacedTile(coord=Coord(2, 0), tile_id="base_u", rotation=90),
        PlacedTile(
            coord=Coord(0, 1),
            tile_id="river_straight_1",
            rotation=0,
            river_index=2,
        ),
    )
    no_lumber = dict(legal_move_destinations(board, Coord(0, 0), has_lumber=False))
    assert Coord(2, 0) in no_lumber
    assert no_lumber[Coord(2, 0)] == 0
    assert Coord(0, 1) not in no_lumber

    with_lumber = dict(legal_move_destinations(board, Coord(0, 0), has_lumber=True))
    assert with_lumber[Coord(0, 1)] == 1

    base = _to_player_turns()
    p0 = replace(
        base.players[0],
        coord=Coord(0, 0),
        resources=(ResourceType.LUMBER,),
    )
    state = replace(
        base,
        board=board,
        players=(p0, base.players[1]),
        active_player_index=0,
        robber_coord=Coord(9, 9),
    )
    after_bridge = move_player(state, Coord(0, 1))
    assert after_bridge.players[0].coord == Coord(0, 1)
    assert ResourceType.LUMBER not in after_bridge.players[0].resources
    river_tile = next(t for t in after_bridge.board if t.coord == Coord(0, 1))
    assert river_tile.has_bridge is True


def test_fast_travel_and_robber_block() -> None:
    board = (
        PlacedTile(
            coord=Coord(0, 0),
            tile_id="base_b",
            rotation=0,
            settlement_owner=PlayerColor.RED,
        ),
        PlacedTile(
            coord=Coord(3, 3),
            tile_id="base_b",
            rotation=0,
            settlement_owner=PlayerColor.BLUE,
        ),
    )
    base = _to_player_turns()
    p0 = replace(base.players[0], coord=Coord(0, 0))
    state = replace(
        base,
        board=board,
        players=(p0, base.players[1]),
        active_player_index=0,
        robber_coord=Coord(9, 9),
    )
    traveled = fast_travel_player(state, Coord(3, 3))
    assert traveled.players[0].coord == Coord(3, 3)

    blocked = replace(state, robber_coord=Coord(3, 3))
    with pytest.raises(ValueError, match="Illegal fast travel"):
        fast_travel_player(blocked, Coord(3, 3))


def test_forage_depletion_channel_and_mend() -> None:
    state = _to_player_turns()
    active_idx = state.active_player_index
    channeled = channel_hexes(state)
    assert len(channeled.players[active_idx].resources) == 2

    foraged = forage_tile(channeled, ResourceType.WOOL)
    assert ResourceType.WOOL in foraged.players[active_idx].resources
    with pytest.raises(ValueError, match="depleted"):
        forage_tile(replace(foraged, actions_remaining=1), ResourceType.GRAIN)

    p = foraged.players[active_idx]
    fatigued_p = replace(
        p,
        hexes=(
            HexState(HexType.MOUNTAINS, standing_meeples=0, fatigued_meeples=1),
            p.hexes[1],
        ),
    )
    players = tuple(
        fatigued_p if i == active_idx else existing
        for i, existing in enumerate(foraged.players)
    )
    mended = mend_meeple(
        replace(foraged, players=players, actions_remaining=1),
        HexType.MOUNTAINS,
    )
    assert mended.players[active_idx].hexes[0].standing_meeples == 1


def test_claim_resource_die_and_trade() -> None:
    base = _to_player_turns()
    active_idx = base.active_player_index
    other_idx = 1 - active_idx
    shared_coord = base.players[active_idx].coord
    p_other = replace(base.players[other_idx], coord=shared_coord)
    players = tuple(
        p_other if i == other_idx else existing
        for i, existing in enumerate(base.players)
    )
    dice = (
        ResourceDie(die_id="die_1", value=1),
        ResourceDie(die_id="die_2", value=6),
    )
    state = replace(base, players=players, resource_dice=dice)

    claimed = claim_resource_die(state, "die_1")
    assert ResourceType.LUMBER in claimed.players[active_idx].resources
    with pytest.raises(ValueError, match="already claimed"):
        claim_resource_die(claimed, "die_1")

    wild = claim_resource_die(state, "die_2", ResourceType.ORE)
    assert ResourceType.ORE in wild.players[active_idx].resources

    traded = trade_resource(wild, other_idx, ResourceType.ORE, direction="give")
    assert ResourceType.ORE not in traded.players[active_idx].resources
    assert ResourceType.ORE in traded.players[other_idx].resources


def test_hand_limit_end_of_round_and_defeat() -> None:
    state = _to_player_turns(faster_clock=True)
    p0_idx = state.active_player_index
    rich_p0 = replace(state.players[p0_idx], resources=(ResourceType.WOOL,) * 9)
    players = tuple(
        rich_p0 if i == p0_idx else existing for i, existing in enumerate(state.players)
    )
    over_limit = replace(state, players=players)
    summary = legal_actions_summary(over_limit)
    assert summary["excess_resources"] == 2

    with pytest.raises(ValueError, match="Must discard exactly 2"):
        end_player_turn(over_limit)

    after_p0 = end_player_turn(over_limit, (ResourceType.WOOL, ResourceType.WOOL))
    assert after_p0.active_player_index == 1 - p0_idx

    next_round = end_player_turn(after_p0)
    assert next_round.phase == GamePhase.START_OF_ROUND
    assert next_round.round_number == 2
    assert next_round.first_player_index == 1

    emptied = replace(
        next_round,
        phase=GamePhase.PLAYER_TURNS,
        turns_completed_this_round=1,
        tile_offer=(),
        tile_stack=(),
    )
    defeated = end_player_turn(emptied)
    assert defeated.phase == GamePhase.GAME_OVER
    assert defeated.outcome == GameOutcome.DEFEAT


def test_exploration_rejects_out_of_phase_placement() -> None:
    state = new_game(GameConfig(player_count=2, seed=55))
    with pytest.raises(ValueError, match="Cannot place offer tile"):
        place_offer_tile(state, 0, Coord(0, -1), 0)
