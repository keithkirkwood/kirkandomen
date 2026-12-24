"""Pure state transitions for the Phase 2 round loop and player actions."""

import random
from dataclasses import replace
from typing import Any

from engine.board import (
    PlacedTile,
    board_map,
    can_place_tile,
    legal_fast_travel_destinations,
    legal_move_destinations,
    shortest_step_toward,
)
from engine.config import dev_card_limit, hand_limit
from engine.setup import (
    OFFER_SIZE,
    GameState,
    HexState,
    PlayerState,
    ResourceDie,
    RobberRollSummary,
    blocked_encounter_coords,
    legal_placements_for_offer,
)
from engine.tiles import encounter_trigger, forage_options_for_tile, get_tile_def
from engine.types import (
    Coord,
    DevCardType,
    Direction,
    GameOutcome,
    GamePhase,
    HexType,
    ResourceType,
    hex_resource,
    orthogonal_neighbors,
    resource_for_die_face,
    step_coord,
)

_CARDINAL_FACES: dict[int, tuple[Direction, str]] = {
    1: (Direction.NORTH, "north"),
    2: (Direction.EAST, "east"),
    3: (Direction.SOUTH, "south"),
    4: (Direction.WEST, "west"),
}


def _step_rng(state: GameState) -> tuple[random.Random, int]:
    # Deterministic gameplay RNG derived strictly from state seed and step counter.
    rng = random.Random(f"{state.seed}:{state.rng_step}")  # noqa: S311
    return rng, state.rng_step + 1


def _update_player(
    state: GameState,
    index: int,
    player: PlayerState,
) -> tuple[PlayerState, ...]:
    return tuple(
        player if idx == index else existing
        for idx, existing in enumerate(state.players)
    )


def _update_tile(
    board: tuple[PlacedTile, ...],
    coord: Coord,
    updated: PlacedTile,
) -> tuple[PlacedTile, ...]:
    return tuple(updated if tile.coord == coord else tile for tile in board)


def _remove_cards[T](cards: tuple[T, ...], to_remove: tuple[T, ...]) -> tuple[T, ...]:
    remaining = list(cards)
    for card in to_remove:
        if card not in remaining:
            msg = f"Cannot discard {card}; not present in hand"
            raise ValueError(msg)
        remaining.remove(card)
    return tuple(remaining)


def _update_hex(
    hexes: tuple[HexState, ...],
    hex_type: HexType,
    *,
    standing_delta: int,
    fatigued_delta: int,
) -> tuple[HexState, ...]:
    matched = [item for item in hexes if item.hex_type == hex_type]
    if not matched:
        msg = f"Player does not control hex {hex_type}"
        raise ValueError(msg)
    target = matched[0]
    new_standing = target.standing_meeples + standing_delta
    new_fatigued = target.fatigued_meeples + fatigued_delta
    if new_standing < 0 or new_fatigued < 0:
        msg = f"Invalid meeple adjustment on hex {hex_type}"
        raise ValueError(msg)
    updated_hex = replace(
        target,
        standing_meeples=new_standing,
        fatigued_meeples=new_fatigued,
    )
    return tuple(updated_hex if item.hex_type == hex_type else item for item in hexes)


def _is_on_or_adjacent(coord_a: Coord, coord_b: Coord) -> bool:
    if coord_a == coord_b:
        return True
    return any(neighbor == coord_b for _, neighbor in orthogonal_neighbors(coord_a))


def _turn_order_indices(first_index: int, player_count: int) -> tuple[int, ...]:
    return tuple(
        (first_index + offset) % player_count for offset in range(player_count)
    )


def _resolve_robber_move(
    state: GameState,
    die_value: int,
) -> tuple[Coord | None, RobberRollSummary]:
    if state.robber_coord is None:
        return None, RobberRollSummary(
            die_value=die_value,
            action="skipped",
            from_coord=None,
            to_coord=None,
        )
    origin = state.robber_coord
    coord_map = board_map(state.board)
    player_targets = frozenset(player.coord for player in state.players)
    home_targets = frozenset(
        tile.coord
        for tile in state.board
        if tile.home_owner is not None or tile.settlement_owner is not None
    )

    if die_value in _CARDINAL_FACES:
        direction, action_label = _CARDINAL_FACES[die_value]
        candidate = step_coord(origin, direction)
        if candidate in coord_map:
            return candidate, RobberRollSummary(
                die_value=die_value,
                action=action_label,
                from_coord=origin,
                to_coord=candidate,
            )
        stalked = shortest_step_toward(state.board, origin, player_targets)
        return stalked, RobberRollSummary(
            die_value=die_value,
            action="stalks",
            from_coord=origin,
            to_coord=stalked,
        )
    if die_value == 5:
        stalked = shortest_step_toward(state.board, origin, player_targets)
        return stalked, RobberRollSummary(
            die_value=die_value,
            action="stalks",
            from_coord=origin,
            to_coord=stalked,
        )
    haunted = shortest_step_toward(state.board, origin, home_targets)
    return haunted, RobberRollSummary(
        die_value=die_value,
        action="haunts",
        from_coord=origin,
        to_coord=haunted,
    )


def _enter_player_turns(state: GameState) -> GameState:
    return replace(
        state,
        phase=GamePhase.PLAYER_TURNS,
        turns_completed_this_round=0,
        active_player_index=state.first_player_index,
        actions_remaining=2,
        pending_hazard_players=(),
    )


def _cycle_unplayable_offer(state: GameState) -> GameState:
    offer = state.tile_offer
    stack = state.tile_stack
    max_attempts = len(offer) + len(stack)
    for _ in range(max_attempts):
        if not offer:
            return replace(state, tile_offer=(), tile_stack=stack)
        temp_state = replace(state, tile_offer=offer, tile_stack=stack)
        if any(legal_placements_for_offer(temp_state)):
            return temp_state
        if not stack:
            return replace(state, tile_offer=(), tile_stack=())
        tucked_stack = (*stack, *offer)
        offer = tucked_stack[:OFFER_SIZE]
        stack = tucked_stack[OFFER_SIZE:]
    return replace(state, tile_offer=(), tile_stack=stack)


def _enter_exploration(state: GameState) -> GameState:
    exploring = replace(
        state,
        phase=GamePhase.EXPLORATION,
        exploration_placed_count=0,
        active_player_index=state.first_player_index,
        pending_hazard_players=(),
    )
    cycled = _cycle_unplayable_offer(exploring)
    if not cycled.tile_offer:
        return _enter_player_turns(cycled)
    return cycled


def start_round(state: GameState) -> GameState:
    """Reset round flags, roll robber & resource dice, and advance the phase."""
    if state.phase != GamePhase.START_OF_ROUND:
        msg = f"Cannot start round during phase {state.phase}"
        raise ValueError(msg)

    rng, next_step = _step_rng(state)
    reset_players = tuple(
        replace(
            player,
            home_perk_used=False,
            claimed_resource_die_this_round=False,
        )
        for player in state.players
    )
    resource_dice = tuple(
        ResourceDie(die_id=f"die_{idx + 1}", value=rng.randint(1, 6))
        for idx in range(len(reset_players))
    )
    robber_roll = rng.randint(1, 6)
    new_robber_coord, summary = _resolve_robber_move(
        replace(state, players=reset_players),
        robber_roll,
    )

    affected = (
        tuple(
            idx
            for idx in _turn_order_indices(
                state.first_player_index,
                len(reset_players),
            )
            if _is_on_or_adjacent(reset_players[idx].coord, new_robber_coord)
        )
        if new_robber_coord is not None
        else ()
    )

    rolled_state = replace(
        state,
        players=reset_players,
        robber_coord=new_robber_coord,
        resource_dice=resource_dice,
        last_robber_roll=summary,
        rng_step=next_step,
    )
    if affected:
        return replace(
            rolled_state,
            phase=GamePhase.ROBBER_HAZARD,
            pending_hazard_players=affected,
            active_player_index=affected[0],
        )
    return _enter_exploration(rolled_state)


def _advance_hazard_queue(state: GameState) -> GameState:
    remaining = state.pending_hazard_players[1:]
    if remaining:
        return replace(
            state,
            pending_hazard_players=remaining,
            active_player_index=remaining[0],
        )
    return _enter_exploration(state)


def resolve_robber_hazard(
    state: GameState,
    player_index: int,
    *,
    choice: str,
    hex_type: HexType | None = None,
    resource: ResourceType | None = None,
) -> GameState:
    """Resolve one player's robber proximity hazard via discard or fatigue."""
    if state.phase != GamePhase.ROBBER_HAZARD:
        msg = f"Cannot resolve robber hazard during phase {state.phase}"
        raise ValueError(msg)
    if not state.pending_hazard_players or state.pending_hazard_players[0] != (
        player_index
    ):
        msg = f"Player {player_index} is not next to resolve robber hazard"
        raise ValueError(msg)

    player = state.players[player_index]
    if player.pending_exhaustion_discard:
        msg = "Player must discard down to 2 resources due to exhaustion"
        raise ValueError(msg)

    match choice:
        case "discard":
            if resource is None:
                msg = "Resource must be specified when discarding"
                raise ValueError(msg)
            updated_player = replace(
                player,
                resources=_remove_cards(player.resources, (resource,)),
            )
        case "fatigue":
            if hex_type is None:
                msg = "Hex type must be specified when taking fatigue"
                raise ValueError(msg)
            updated_hexes = _update_hex(
                player.hexes,
                hex_type,
                standing_delta=-1,
                fatigued_delta=1,
            )
            total_standing = sum(item.standing_meeples for item in updated_hexes)
            if total_standing == 0:
                updated_player = replace(
                    player,
                    hexes=updated_hexes,
                    coord=player.home_coord,
                    is_exhausted=True,
                    pending_exhaustion_discard=len(player.resources) > 2,
                )
            else:
                updated_player = replace(player, hexes=updated_hexes)
        case _:
            msg = f"Invalid hazard choice: {choice!r}"
            raise ValueError(msg)

    next_state = replace(
        state,
        players=_update_player(state, player_index, updated_player),
    )
    if updated_player.pending_exhaustion_discard:
        return next_state
    return _advance_hazard_queue(next_state)


def resolve_exhaustion_discard(
    state: GameState,
    player_index: int,
    discard_resources: tuple[ResourceType, ...],
) -> GameState:
    """Discard down to at most 2 resource cards after becoming exhausted."""
    if state.phase != GamePhase.ROBBER_HAZARD:
        msg = f"Cannot resolve exhaustion discard during phase {state.phase}"
        raise ValueError(msg)
    player = state.players[player_index]
    if not player.pending_exhaustion_discard:
        msg = f"Player {player_index} has no pending exhaustion discard"
        raise ValueError(msg)

    required = max(0, len(player.resources) - 2)
    if len(discard_resources) != required:
        msg = f"Must discard exactly {required} resources, got {len(discard_resources)}"
        raise ValueError(msg)

    updated_player = replace(
        player,
        resources=_remove_cards(player.resources, discard_resources),
        pending_exhaustion_discard=False,
    )
    next_state = replace(
        state,
        players=_update_player(state, player_index, updated_player),
    )
    return _advance_hazard_queue(next_state)


def place_offer_tile(
    state: GameState,
    offer_index: int,
    coord: Coord,
    rotation: int,
) -> GameState:
    """Place a tile from the offer row during Exploration, spawning a token if due."""
    if state.phase != GamePhase.EXPLORATION:
        msg = f"Cannot place offer tile during phase {state.phase}"
        raise ValueError(msg)
    if not (0 <= offer_index < len(state.tile_offer)):
        msg = f"Invalid offer_index {offer_index}"
        raise ValueError(msg)

    tile_id = state.tile_offer[offer_index]
    tile_def = get_tile_def(tile_id)
    blocked = blocked_encounter_coords(state)
    if not can_place_tile(
        state.board,
        tile_def,
        coord,
        rotation,
        blocked_encounter_coords=blocked,
    ):
        msg = (
            f"Illegal placement for {tile_id} at ({coord.x}, {coord.y}) rot={rotation}"
        )
        raise ValueError(msg)

    should_spawn_token = encounter_trigger(tile_def) is not None and bool(
        state.encounter_pool,
    )
    encounter_token = state.encounter_pool[0] if should_spawn_token else None
    remaining_encounters = (
        state.encounter_pool[1:] if should_spawn_token else state.encounter_pool
    )

    placed_tile = PlacedTile(
        coord=coord,
        tile_id=tile_id,
        rotation=rotation,
        encounter_token=encounter_token,
        encounter_revealed=False,
    )
    remaining_offer = tuple(
        item for idx, item in enumerate(state.tile_offer) if idx != offer_index
    )
    if state.tile_stack:
        new_offer = (state.tile_stack[0], *remaining_offer)
        new_stack = state.tile_stack[1:]
    else:
        new_offer = remaining_offer
        new_stack = ()

    placed_count = state.exploration_placed_count + 1
    next_state = replace(
        state,
        board=(*state.board, placed_tile),
        tile_offer=new_offer,
        tile_stack=new_stack,
        encounter_pool=remaining_encounters,
        exploration_placed_count=placed_count,
    )
    if placed_count >= len(state.players):
        return _enter_player_turns(next_state)

    advanced = replace(
        next_state,
        active_player_index=(state.active_player_index + 1) % len(state.players),
    )
    cycled = _cycle_unplayable_offer(advanced)
    if not cycled.tile_offer:
        return _enter_player_turns(cycled)
    return cycled


def _require_turn_action(state: GameState) -> PlayerState:
    if state.phase != GamePhase.PLAYER_TURNS:
        msg = f"Cannot take turn action during phase {state.phase}"
        raise ValueError(msg)
    player = state.players[state.active_player_index]
    if player.is_exhausted:
        msg = "Exhausted player must recover before taking other actions"
        raise ValueError(msg)
    if state.actions_remaining < 1:
        msg = "No actions remaining this turn"
        raise ValueError(msg)
    return player


def _is_tile_blocked(state: GameState, tile: PlacedTile) -> bool:
    return tile.encounter_token is not None or state.robber_coord == tile.coord


def _can_channel_on_tile(state: GameState, tile: PlacedTile) -> bool:
    if _is_tile_blocked(state, tile):
        return False
    tile_def = get_tile_def(tile.tile_id)
    is_land_monastery = not tile_def.is_river and tile_def.has_monastery
    return (
        tile.home_owner is not None
        or tile.settlement_owner is not None
        or is_land_monastery
    )


def _channel_yield(player: PlayerState) -> tuple[ResourceType, ...]:
    return tuple(
        hex_resource(hex_state.hex_type)
        for hex_state in player.hexes
        for _ in range(hex_state.standing_meeples)
    )


def move_player(state: GameState, destination: Coord) -> GameState:
    """Move the active player orthogonally (or 2 tiles along a connected road)."""
    player = _require_turn_action(state)
    has_lumber = ResourceType.LUMBER in player.resources
    legal = dict(
        legal_move_destinations(state.board, player.coord, has_lumber=has_lumber),
    )
    if destination not in legal:
        msg = f"Illegal move destination ({destination.x}, {destination.y})"
        raise ValueError(msg)

    lumber_cost = legal[destination]
    resources = (
        _remove_cards(player.resources, (ResourceType.LUMBER,) * lumber_cost)
        if lumber_cost > 0
        else player.resources
    )
    board = state.board
    if lumber_cost > 0:
        dest_tile = board_map(board)[destination]
        if dest_tile.river_index is not None and dest_tile.river_index != 12:
            board = _update_tile(
                board,
                destination,
                replace(dest_tile, has_bridge=True),
            )

    updated_player = replace(player, coord=destination, resources=resources)
    return replace(
        state,
        board=board,
        players=_update_player(state, state.active_player_index, updated_player),
        actions_remaining=state.actions_remaining - 1,
    )


def fast_travel_player(state: GameState, destination: Coord) -> GameState:
    """Fast Travel between settlements for 1 Move action."""
    player = _require_turn_action(state)
    legal = legal_fast_travel_destinations(
        state.board,
        player.coord,
        robber_coord=state.robber_coord,
    )
    if destination not in legal:
        msg = f"Illegal fast travel destination ({destination.x}, {destination.y})"
        raise ValueError(msg)

    updated_player = replace(player, coord=destination)
    return replace(
        state,
        players=_update_player(state, state.active_player_index, updated_player),
        actions_remaining=state.actions_remaining - 1,
    )


def forage_tile(state: GameState, resource: ResourceType) -> GameState:
    """Forage 1 resource from the active player's current tile and deplete it."""
    player = _require_turn_action(state)
    tile = board_map(state.board)[player.coord]
    if tile.is_depleted:
        msg = "Cannot forage a depleted tile"
        raise ValueError(msg)
    if _is_tile_blocked(state, tile):
        msg = "Cannot forage on a tile blocked by an encounter or the robber"
        raise ValueError(msg)

    options = forage_options_for_tile(get_tile_def(tile.tile_id))
    if resource not in options:
        msg = f"Resource {resource} cannot be foraged on tile {tile.tile_id}"
        raise ValueError(msg)

    updated_tile = replace(tile, is_depleted=True)
    updated_player = replace(player, resources=(*player.resources, resource))
    return replace(
        state,
        board=_update_tile(state.board, tile.coord, updated_tile),
        players=_update_player(state, state.active_player_index, updated_player),
        actions_remaining=state.actions_remaining - 1,
    )


def channel_hexes(state: GameState) -> GameState:
    """Draw resource cards matching standing meeples on each of the player's hexes."""
    player = _require_turn_action(state)
    tile = board_map(state.board)[player.coord]
    if not _can_channel_on_tile(state, tile):
        msg = "Cannot channel on this tile"
        raise ValueError(msg)

    gained = _channel_yield(player)
    updated_player = replace(player, resources=(*player.resources, *gained))
    return replace(
        state,
        players=_update_player(state, state.active_player_index, updated_player),
        actions_remaining=state.actions_remaining - 1,
    )


def mend_meeple(state: GameState, hex_type: HexType) -> GameState:
    """Stand 1 fatigued meeple back up on the specified hex."""
    player = _require_turn_action(state)
    updated_hexes = _update_hex(
        player.hexes,
        hex_type,
        standing_delta=1,
        fatigued_delta=-1,
    )
    updated_player = replace(player, hexes=updated_hexes)
    return replace(
        state,
        players=_update_player(state, state.active_player_index, updated_player),
        actions_remaining=state.actions_remaining - 1,
    )


def recover_from_exhaustion(state: GameState, hex_type: HexType) -> GameState:
    """Spend both actions recovering from exhaustion and immediately end the turn."""
    if state.phase != GamePhase.PLAYER_TURNS:
        msg = f"Cannot recover during phase {state.phase}"
        raise ValueError(msg)
    player = state.players[state.active_player_index]
    if not player.is_exhausted:
        msg = "Active player is not exhausted"
        raise ValueError(msg)
    if state.actions_remaining != 2:
        msg = "Exhausted recovery requires a full turn"
        raise ValueError(msg)

    updated_hexes = _update_hex(
        player.hexes,
        hex_type,
        standing_delta=1,
        fatigued_delta=-1,
    )
    updated_player = replace(player, hexes=updated_hexes, is_exhausted=False)
    recovered = replace(
        state,
        players=_update_player(state, state.active_player_index, updated_player),
        actions_remaining=0,
    )
    return end_player_turn(recovered)


def claim_resource_die(
    state: GameState,
    die_id: str,
    chosen_resource: ResourceType | None = None,
) -> GameState:
    """Claim 1 unclaimed resource die as a free action (once per round per player)."""
    if state.phase != GamePhase.PLAYER_TURNS:
        msg = f"Cannot claim resource die during phase {state.phase}"
        raise ValueError(msg)
    player = state.players[state.active_player_index]
    if player.is_exhausted:
        msg = "Exhausted player cannot claim a resource die"
        raise ValueError(msg)
    if player.claimed_resource_die_this_round:
        msg = "Player already claimed a resource die this round"
        raise ValueError(msg)

    matching = [die for die in state.resource_dice if die.die_id == die_id]
    if not matching:
        msg = f"Unknown resource die {die_id!r}"
        raise ValueError(msg)
    die = matching[0]
    if die.claimed_by is not None:
        msg = f"Resource die {die_id!r} has already been claimed"
        raise ValueError(msg)

    fixed_resource = resource_for_die_face(die.value)
    if fixed_resource is None:
        if chosen_resource is None:
            msg = "A resource choice is required for a wild die (6)"
            raise ValueError(msg)
        gained = chosen_resource
    else:
        if chosen_resource is not None and chosen_resource != fixed_resource:
            msg = f"Die face {die.value} grants {fixed_resource}, not {chosen_resource}"
            raise ValueError(msg)
        gained = fixed_resource

    updated_dice = tuple(
        replace(item, claimed_by=player.color) if item.die_id == die_id else item
        for item in state.resource_dice
    )
    updated_player = replace(
        player,
        resources=(*player.resources, gained),
        claimed_resource_die_this_round=True,
    )
    return replace(
        state,
        resource_dice=updated_dice,
        players=_update_player(state, state.active_player_index, updated_player),
    )


def trade_resource(
    state: GameState,
    target_player_index: int,
    resource: ResourceType,
    *,
    direction: str = "give",
) -> GameState:
    """Trade 1 resource card with a co-located ally as a free action."""
    if state.phase != GamePhase.PLAYER_TURNS:
        msg = f"Cannot trade during phase {state.phase}"
        raise ValueError(msg)
    active_index = state.active_player_index
    player = state.players[active_index]
    if player.is_exhausted:
        msg = "Exhausted player cannot trade"
        raise ValueError(msg)
    if not (0 <= target_player_index < len(state.players)):
        msg = f"Invalid target_player_index {target_player_index}"
        raise ValueError(msg)
    if target_player_index == active_index:
        msg = "Cannot trade with yourself"
        raise ValueError(msg)
    ally = state.players[target_player_index]
    if ally.coord != player.coord:
        msg = "Can only trade with an ally on the same tile"
        raise ValueError(msg)

    match direction:
        case "give":
            new_player = replace(
                player,
                resources=_remove_cards(player.resources, (resource,)),
            )
            new_ally = replace(ally, resources=(*ally.resources, resource))
        case "take":
            new_player = replace(player, resources=(*player.resources, resource))
            new_ally = replace(
                ally,
                resources=_remove_cards(ally.resources, (resource,)),
            )
        case _:
            msg = f"Invalid trade direction {direction!r}"
            raise ValueError(msg)

    players = _update_player(state, active_index, new_player)
    players = _update_player(
        replace(state, players=players),
        target_player_index,
        new_ally,
    )
    return replace(state, players=players)


def _run_end_of_round(state: GameState) -> GameState:
    if not state.tile_stack and not state.tile_offer and state.objective_tokens:
        return replace(state, phase=GamePhase.GAME_OVER, outcome=GameOutcome.DEFEAT)

    discard_count = 2 if state.config.faster_clock else 1
    kept = (
        state.tile_offer[:-discard_count]
        if discard_count < len(state.tile_offer)
        else ()
    )
    need = OFFER_SIZE - len(kept)
    drawn = state.tile_stack[:need]
    new_stack = state.tile_stack[need:]
    new_offer = (*reversed(drawn), *kept)

    if not new_stack and not new_offer and state.objective_tokens:
        return replace(
            state,
            tile_offer=new_offer,
            tile_stack=new_stack,
            phase=GamePhase.GAME_OVER,
            outcome=GameOutcome.DEFEAT,
        )

    robber_coord = state.robber_coord
    if robber_coord is None:
        robber_coord = next(
            tile.coord for tile in state.board if tile.river_index == 12
        )

    next_first = (state.first_player_index + 1) % len(state.players)
    return replace(
        state,
        round_number=state.round_number + 1,
        phase=GamePhase.START_OF_ROUND,
        tile_offer=new_offer,
        tile_stack=new_stack,
        robber_coord=robber_coord,
        first_player_index=next_first,
        active_player_index=next_first,
        actions_remaining=0,
        exploration_placed_count=0,
        turns_completed_this_round=0,
        resource_dice=(),
        pending_hazard_players=(),
    )


def end_player_turn(
    state: GameState,
    discard_resources: tuple[ResourceType, ...] = (),
    discard_dev_cards: tuple[DevCardType, ...] = (),
) -> GameState:
    """End the active player's turn after enforcing resource and dev card limits."""
    if state.phase != GamePhase.PLAYER_TURNS:
        msg = f"Cannot end turn during phase {state.phase}"
        raise ValueError(msg)
    player = state.players[state.active_player_index]
    if player.is_exhausted:
        msg = "Exhausted player must recover instead of ending turn normally"
        raise ValueError(msg)

    res_limit = hand_limit(state.config, player.vp_card)
    dev_limit = dev_card_limit(player.vp_card)
    excess_res = max(0, len(player.resources) - res_limit)
    excess_dev = max(0, len(player.dev_cards) - dev_limit)
    if len(discard_resources) != excess_res:
        msg = (
            f"Must discard exactly {excess_res} resources, got {len(discard_resources)}"
        )
        raise ValueError(msg)
    if len(discard_dev_cards) != excess_dev:
        msg = (
            f"Must discard exactly {excess_dev} dev cards, got {len(discard_dev_cards)}"
        )
        raise ValueError(msg)

    updated_player = replace(
        player,
        resources=_remove_cards(player.resources, discard_resources),
        dev_cards=_remove_cards(player.dev_cards, discard_dev_cards),
    )
    updated_players = _update_player(state, state.active_player_index, updated_player)
    completed = state.turns_completed_this_round + 1
    next_state = replace(
        state,
        players=updated_players,
        turns_completed_this_round=completed,
    )
    if completed >= len(state.players):
        return _run_end_of_round(next_state)
    return replace(
        next_state,
        active_player_index=(state.active_player_index + 1) % len(state.players),
        actions_remaining=2,
    )


def _hazard_summary(state: GameState) -> dict[str, Any] | None:
    if state.phase != GamePhase.ROBBER_HAZARD or not state.pending_hazard_players:
        return None
    idx = state.pending_hazard_players[0]
    player = state.players[idx]
    return {
        "player_index": idx,
        "can_discard_resources": sorted({res.value for res in player.resources}),
        "fatigue_hexes": [
            h.hex_type.value for h in player.hexes if h.standing_meeples > 0
        ],
        "pending_exhaustion_discard": player.pending_exhaustion_discard,
        "exhaustion_discard_count": (
            max(0, len(player.resources) - 2)
            if player.pending_exhaustion_discard
            else 0
        ),
    }


def legal_actions_summary(state: GameState) -> dict[str, Any]:
    """Return a JSON-compatible summary of legal actions for the active player."""
    player = state.players[state.active_player_index]
    res_limit = hand_limit(state.config, player.vp_card)
    dev_limit = dev_card_limit(player.vp_card)
    in_turn = state.phase == GamePhase.PLAYER_TURNS
    can_act = in_turn and not player.is_exhausted and state.actions_remaining >= 1
    tile = board_map(state.board).get(player.coord)

    moves = (
        [
            {"x": c.x, "y": c.y, "lumber_cost": cost}
            for c, cost in legal_move_destinations(
                state.board,
                player.coord,
                has_lumber=ResourceType.LUMBER in player.resources,
            )
        ]
        if can_act
        else []
    )
    fast_travel = (
        [
            {"x": c.x, "y": c.y}
            for c in legal_fast_travel_destinations(
                state.board,
                player.coord,
                robber_coord=state.robber_coord,
            )
        ]
        if can_act
        else []
    )
    forage_options = (
        [res.value for res in forage_options_for_tile(get_tile_def(tile.tile_id))]
        if can_act
        and tile is not None
        and not tile.is_depleted
        and not _is_tile_blocked(state, tile)
        else []
    )
    can_channel = can_act and tile is not None and _can_channel_on_tile(state, tile)
    mend_hexes = (
        [h.hex_type.value for h in player.hexes if h.fatigued_meeples > 0]
        if can_act
        else []
    )
    recover_hexes = (
        [h.hex_type.value for h in player.hexes if h.fatigued_meeples > 0]
        if in_turn and player.is_exhausted
        else []
    )
    claimable_dice = (
        [die.die_id for die in state.resource_dice if die.claimed_by is None]
        if in_turn
        and not player.is_exhausted
        and not player.claimed_resource_die_this_round
        else []
    )
    trade_allies = (
        [
            idx
            for idx, other in enumerate(state.players)
            if idx != state.active_player_index and other.coord == player.coord
        ]
        if in_turn and not player.is_exhausted
        else []
    )

    return {
        "phase": state.phase.value,
        "can_start_round": state.phase == GamePhase.START_OF_ROUND,
        "pending_hazard": _hazard_summary(state),
        "moves": moves,
        "fast_travel": fast_travel,
        "forage_options": forage_options,
        "can_channel": can_channel,
        "channel_yield": (
            [res.value for res in _channel_yield(player)] if can_channel else []
        ),
        "mend_hexes": mend_hexes,
        "recover_hexes": recover_hexes,
        "claimable_dice": claimable_dice,
        "trade_allies": trade_allies,
        "can_end_turn": in_turn and not player.is_exhausted,
        "excess_resources": max(0, len(player.resources) - res_limit),
        "excess_dev_cards": max(0, len(player.dev_cards) - dev_limit),
        "resource_hand_limit": res_limit,
        "dev_card_hand_limit": dev_limit,
    }
