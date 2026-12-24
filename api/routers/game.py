"""Thin stateless API routes delegating all rules logic to engine/."""

from collections.abc import Callable
from typing import Any

from fastapi import APIRouter, HTTPException

from api.models.game import (
    ActionRequest,
    GameResponse,
    NewGameRequest,
    PlacementOption,
    PlaceTileRequest,
    ThemeListResponse,
    TileCatalogResponse,
)
from engine import (
    DEFAULT_THEME_ID,
    TILE_REGISTRY,
    Coord,
    GameConfig,
    GamePhase,
    GameState,
    channel_hexes,
    claim_resource_die,
    end_player_turn,
    fast_travel_player,
    forage_tile,
    legal_actions_summary,
    legal_placements_for_offer,
    list_themes,
    load_theme,
    mend_meeple,
    move_player,
    new_game,
    place_offer_tile,
    recover_from_exhaustion,
    resolve_exhaustion_discard,
    resolve_robber_hazard,
    start_round,
    state_from_dict,
    state_to_dict,
    tile_def_to_dict,
    trade_resource,
)
from engine.types import DevCardType, HexType, ResourceType

router = APIRouter(prefix="/api", tags=["game"])


def _build_game_response(state: GameState) -> GameResponse:
    legal_by_offer = (
        [
            [
                PlacementOption(x=coord.x, y=coord.y, rotation=rotation)
                for coord, rotation in options
            ]
            for options in legal_placements_for_offer(state)
        ]
        if state.phase == GamePhase.EXPLORATION
        else []
    )
    return GameResponse(
        state=state_to_dict(state),
        legal_placements_by_offer=legal_by_offer,
        legal_actions=legal_actions_summary(state),
    )


def _handle_resolve_hazard(state: GameState, params: dict[str, Any]) -> GameState:
    hex_raw = params.get("hex_type")
    res_raw = params.get("resource")
    return resolve_robber_hazard(
        state,
        int(params["player_index"]),
        choice=str(params["choice"]),
        hex_type=HexType(hex_raw) if hex_raw is not None else None,
        resource=ResourceType(res_raw) if res_raw is not None else None,
    )


def _handle_claim_die(state: GameState, params: dict[str, Any]) -> GameState:
    chosen = params.get("resource")
    return claim_resource_die(
        state,
        str(params["die_id"]),
        ResourceType(chosen) if chosen is not None else None,
    )


_ACTION_HANDLERS: dict[str, Callable[[GameState, dict[str, Any]], GameState]] = {
    "start_round": lambda state, _params: start_round(state),
    "resolve_hazard": _handle_resolve_hazard,
    "resolve_exhaustion_discard": lambda state, params: resolve_exhaustion_discard(
        state,
        int(params["player_index"]),
        tuple(ResourceType(r) for r in params.get("resources", [])),
    ),
    "place_tile": lambda state, params: place_offer_tile(
        state,
        int(params["offer_index"]),
        Coord(x=int(params["x"]), y=int(params["y"])),
        int(params["rotation"]),
    ),
    "move": lambda state, params: move_player(
        state,
        Coord(x=int(params["x"]), y=int(params["y"])),
    ),
    "fast_travel": lambda state, params: fast_travel_player(
        state,
        Coord(x=int(params["x"]), y=int(params["y"])),
    ),
    "forage": lambda state, params: forage_tile(
        state,
        ResourceType(params["resource"]),
    ),
    "channel": lambda state, _params: channel_hexes(state),
    "mend": lambda state, params: mend_meeple(state, HexType(params["hex_type"])),
    "recover": lambda state, params: recover_from_exhaustion(
        state,
        HexType(params["hex_type"]),
    ),
    "claim_die": _handle_claim_die,
    "trade": lambda state, params: trade_resource(
        state,
        int(params["target_player_index"]),
        ResourceType(params["resource"]),
        direction=str(params.get("direction", "give")),
    ),
    "end_turn": lambda state, params: end_player_turn(
        state,
        tuple(ResourceType(r) for r in params.get("discard_resources", [])),
        tuple(DevCardType(d) for d in params.get("discard_dev_cards", [])),
    ),
}


def _dispatch_action(
    state: GameState,
    action: str,
    params: dict[str, Any],
) -> GameState:
    handler = _ACTION_HANDLERS.get(action)
    if handler is None:
        msg = f"Unknown action: {action!r}"
        raise ValueError(msg)
    return handler(state, params)


@router.get("/health")
def health_check() -> dict[str, str]:
    """Return a basic health status response."""
    return {"status": "ok"}


@router.get("/tiles", response_model=TileCatalogResponse)
def get_tiles() -> TileCatalogResponse:
    """Return metadata for all River and base Carcassonne tile definitions."""
    tiles = {
        tile_id: tile_def_to_dict(tile_def)
        for tile_id, tile_def in TILE_REGISTRY.items()
    }
    return TileCatalogResponse(tiles=tiles)


@router.get("/themes", response_model=ThemeListResponse)
def get_themes() -> ThemeListResponse:
    """Return the available theme pack IDs and the default theme."""
    return ThemeListResponse(
        themes=list(list_themes()),
        default_theme=DEFAULT_THEME_ID,
    )


@router.get("/theme")
def get_theme(theme_id: str = DEFAULT_THEME_ID) -> dict[str, Any]:
    """Return the display strings and palette for the requested theme pack."""
    try:
        return load_theme(theme_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/game/new", response_model=GameResponse)
def create_game(payload: NewGameRequest) -> GameResponse:
    """Create a new stateless game from the requested configuration."""
    config = GameConfig(
        player_count=payload.player_count,
        seed=payload.seed,
        easy_mode=payload.easy_mode,
        extra_objective_token=payload.extra_objective_token,
        small_tile_stack=payload.small_tile_stack,
        tight_hand_limit=payload.tight_hand_limit,
        starting_dev_card=payload.starting_dev_card,
        faster_clock=payload.faster_clock,
    )
    try:
        state = new_game(config)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _build_game_response(state)


@router.post("/game/place-tile", response_model=GameResponse)
def place_tile(payload: PlaceTileRequest) -> GameResponse:
    """Validate and apply an offer tile placement to the supplied game state."""
    try:
        current_state = state_from_dict(payload.state)
        next_state = place_offer_tile(
            current_state,
            payload.offer_index,
            Coord(x=payload.x, y=payload.y),
            payload.rotation,
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _build_game_response(next_state)


@router.post("/game/action", response_model=GameResponse)
def perform_action(payload: ActionRequest) -> GameResponse:
    """Validate and apply a round-loop action to the supplied game state."""
    try:
        current_state = state_from_dict(payload.state)
        next_state = _dispatch_action(current_state, payload.action, payload.params)
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return _build_game_response(next_state)
