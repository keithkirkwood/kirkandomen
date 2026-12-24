"""Immutable game state, initial setup, and Phase 1 tile placement transitions."""

import random
import secrets
from dataclasses import dataclass, replace

from engine.board import (
    PlacedTile,
    can_place_tile,
    generate_river,
    legal_home_placements,
    legal_placements,
)
from engine.config import (
    GameConfig,
    objective_token_count,
    tile_stack_size,
    validate_config,
)
from engine.tiles import BASE_TILE_COUNTS, encounter_trigger, get_tile_def
from engine.types import (
    Coord,
    DevCardType,
    HexType,
    PlayerColor,
    ResourceType,
    VpCardType,
)

_OBJECTIVE_TOKEN_POOL: tuple[int, ...] = (8, 9, 10, 10, 11, 11, 12)
_ENCOUNTER_TOKEN_POOL: tuple[int, ...] = (3, 3, 4, 4, 5, 5, 6, 6, 8, 9)
_DEV_DECK_TEMPLATE: tuple[DevCardType, ...] = (
    *(DevCardType.KNIGHT,) * 6,
    *(DevCardType.ROAD_BUILDING,) * 2,
    *(DevCardType.YEAR_OF_PLENTY,) * 2,
    *(DevCardType.MONOPOLY,) * 2,
)
_OFFER_SIZE = 3


@dataclass(frozen=True)
class HexState:
    """State of a single player Catan terrain hex."""

    hex_type: HexType
    standing_meeples: int
    fatigued_meeples: int
    has_city: bool = False


@dataclass(frozen=True)
class PlayerState:
    """Immutable state for one player."""

    name: str
    color: PlayerColor
    vp_card: VpCardType
    coord: Coord
    home_coord: Coord
    hexes: tuple[HexState, ...]
    reserve_meeples: int
    resources: tuple[ResourceType, ...]
    dev_cards: tuple[DevCardType, ...]
    home_perk_used: bool = False


@dataclass(frozen=True)
class ObjectiveToken:
    """State of a single sealed/unsealed objective number token."""

    token_id: str
    value: int
    is_sealed: bool = True
    is_revealed: bool = False
    cleared_encounters: tuple[int, ...] = ()


@dataclass(frozen=True)
class GameState:
    """Complete immutable snapshot of a game."""

    config: GameConfig
    seed: int
    round_number: int
    phase: str
    board: tuple[PlacedTile, ...]
    players: tuple[PlayerState, ...]
    robber_coord: Coord
    tile_offer: tuple[str, ...]
    tile_stack: tuple[str, ...]
    objective_tokens: tuple[ObjectiveToken, ...]
    encounter_pool: tuple[int, ...]
    dev_deck: tuple[DevCardType, ...]
    first_player_index: int
    active_player_index: int


def _expanded_base_pool() -> tuple[str, ...]:
    return tuple(tile_id for tile_id, count in BASE_TILE_COUNTS for _ in range(count))


def _split_monasteries(
    pool: tuple[str, ...],
) -> tuple[tuple[str, ...], tuple[str, ...]]:
    monasteries = tuple(
        tile_id for tile_id in pool if get_tile_def(tile_id).has_monastery
    )
    others = tuple(
        tile_id for tile_id in pool if not get_tile_def(tile_id).has_monastery
    )
    return monasteries, others


def _place_home_tiles(
    board: tuple[PlacedTile, ...],
    home_tile_ids: tuple[str, ...],
    player_colors: tuple[PlayerColor, ...],
    rng: random.Random,
) -> tuple[tuple[PlacedTile, ...], tuple[Coord, ...]]:
    current_board = board
    home_coords: tuple[Coord, ...] = ()
    for tile_id, color in zip(home_tile_ids, player_colors, strict=True):
        tile_def = get_tile_def(tile_id)
        options = legal_home_placements(current_board, tile_def)
        if not options:
            msg = f"No legal home tile placement found for player {color}"
            raise ValueError(msg)
        coord, rotation = rng.choice(options)
        home_tile = PlacedTile(
            coord=coord,
            tile_id=tile_id,
            rotation=rotation,
            home_owner=color,
        )
        current_board = (*current_board, home_tile)
        home_coords = (*home_coords, coord)
    return current_board, home_coords


def _deal_starting_dev_cards(
    dev_deck: tuple[DevCardType, ...],
    player_count: int,
    *,
    enabled: bool,
) -> tuple[tuple[tuple[DevCardType, ...], ...], tuple[DevCardType, ...]]:
    if not enabled:
        return tuple(() for _ in range(player_count)), dev_deck
    hands = tuple((dev_deck[idx],) for idx in range(player_count))
    return hands, dev_deck[player_count:]


def blocked_encounter_coords(state: GameState) -> frozenset[Coord]:
    """Return coords that encounter tiles may not be placed orthogonally next to.

    Args:
        state: Current game state snapshot.

    Returns:
        Frozenset of protected coordinates (players, homes, settlements, river ends).
    """
    player_coords = {player.coord for player in state.players}
    home_coords = {tile.coord for tile in state.board if tile.home_owner is not None}
    settlement_coords = {
        tile.coord for tile in state.board if tile.settlement_owner is not None
    }
    river_end_coords = {
        tile.coord for tile in state.board if tile.river_index in {1, 12}
    }
    return frozenset(player_coords | home_coords | settlement_coords | river_end_coords)


def new_game(config: GameConfig) -> GameState:
    """Create a new deterministic GameState from a GameConfig.

    Args:
        config: Game setup options and difficulty tuning flags.

    Returns:
        Initialized immutable GameState ready for play.
    """
    normalized = validate_config(config)
    seed = (
        normalized.seed
        if normalized.seed is not None
        else secrets.randbelow(2**31 - 1) + 1
    )
    # Deterministic gameplay RNG seeded explicitly for reproducible playtests.
    rng = random.Random(seed)  # noqa: S311

    river_board = generate_river(rng)
    lake_coord = next(tile.coord for tile in river_board if tile.river_index == 12)

    all_monasteries, non_monasteries = _split_monasteries(_expanded_base_pool())
    shuffled_monasteries = tuple(rng.sample(all_monasteries, len(all_monasteries)))
    home_tile_ids = shuffled_monasteries[: normalized.player_count]
    remaining_monasteries = shuffled_monasteries[normalized.player_count :]

    player_colors = tuple(spec.color for spec in normalized.player_specs)
    board, home_coords = _place_home_tiles(
        river_board,
        home_tile_ids,
        player_colors,
        rng,
    )

    total_stack_count = tile_stack_size(normalized)
    needed_non_monasteries = total_stack_count - len(remaining_monasteries)
    chosen_non_monasteries = tuple(
        rng.sample(non_monasteries, needed_non_monasteries),
    )
    unshuffled_stack = (*remaining_monasteries, *chosen_non_monasteries)
    shuffled_stack = tuple(rng.sample(unshuffled_stack, len(unshuffled_stack)))
    tile_offer = shuffled_stack[:_OFFER_SIZE]
    tile_stack = shuffled_stack[_OFFER_SIZE:]

    objective_values = tuple(
        rng.sample(_OBJECTIVE_TOKEN_POOL, objective_token_count(normalized)),
    )
    objective_tokens = tuple(
        ObjectiveToken(token_id=f"obj_{idx + 1}", value=value)
        for idx, value in enumerate(objective_values)
    )
    encounter_pool = tuple(
        rng.sample(_ENCOUNTER_TOKEN_POOL, len(_ENCOUNTER_TOKEN_POOL)),
    )
    shuffled_dev_cards = tuple(
        rng.sample(_DEV_DECK_TEMPLATE, len(_DEV_DECK_TEMPLATE)),
    )
    starting_dev_cards, dev_deck = _deal_starting_dev_cards(
        shuffled_dev_cards,
        normalized.player_count,
        enabled=normalized.starting_dev_card,
    )

    players = tuple(
        PlayerState(
            name=spec.name,
            color=spec.color,
            vp_card=spec.vp_card,
            coord=home_coord,
            home_coord=home_coord,
            hexes=tuple(
                HexState(
                    hex_type=hex_type,
                    standing_meeples=1,
                    fatigued_meeples=0,
                )
                for hex_type in spec.hexes
            ),
            reserve_meeples=5,
            resources=(),
            dev_cards=dev_cards,
        )
        for spec, home_coord, dev_cards in zip(
            normalized.player_specs,
            home_coords,
            starting_dev_cards,
            strict=True,
        )
    )

    return GameState(
        config=normalized,
        seed=seed,
        round_number=1,
        phase="exploration",
        board=board,
        players=players,
        robber_coord=lake_coord,
        tile_offer=tile_offer,
        tile_stack=tile_stack,
        objective_tokens=objective_tokens,
        encounter_pool=encounter_pool,
        dev_deck=dev_deck,
        first_player_index=0,
        active_player_index=0,
    )


def legal_placements_for_offer(
    state: GameState,
) -> tuple[tuple[tuple[Coord, int], ...], ...]:
    """Return legal (coord, rotation) placements for each tile in the offer row.

    Args:
        state: Current game state snapshot.

    Returns:
        Tuple aligned with state.tile_offer containing valid (Coord, rotation) pairs.
    """
    blocked = blocked_encounter_coords(state)
    return tuple(
        legal_placements(
            state.board,
            get_tile_def(tile_id),
            blocked_encounter_coords=blocked,
        )
        for tile_id in state.tile_offer
    )


def place_offer_tile(
    state: GameState,
    offer_index: int,
    coord: Coord,
    rotation: int,
) -> GameState:
    """Place a tile from the offer row on the board, spawning a token if needed.

    Args:
        state: Current game state snapshot.
        offer_index: Index of the selected tile within state.tile_offer.
        coord: Target grid coordinate on the board.
        rotation: Clockwise rotation in degrees (0, 90, 180, or 270).

    Returns:
        Updated immutable GameState with the tile placed and offer refilled.

    Raises:
        ValueError: If offer_index is out of range or placement is illegal.
    """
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

    return replace(
        state,
        board=(*state.board, placed_tile),
        tile_offer=new_offer,
        tile_stack=new_stack,
        encounter_pool=remaining_encounters,
        active_player_index=(state.active_player_index + 1) % len(state.players),
    )
