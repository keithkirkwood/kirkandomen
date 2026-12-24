"""Thin stateless API routes delegating all rules logic to engine/."""

from typing import Any

from fastapi import APIRouter, HTTPException

from api.models.game import (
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
    GameState,
    legal_placements_for_offer,
    list_themes,
    load_theme,
    new_game,
    place_offer_tile,
    state_from_dict,
    state_to_dict,
    tile_def_to_dict,
)

router = APIRouter(prefix="/api", tags=["game"])


def _build_game_response(state: GameState) -> GameResponse:
    legal_by_offer = [
        [
            PlacementOption(x=coord.x, y=coord.y, rotation=rotation)
            for coord, rotation in options
        ]
        for options in legal_placements_for_offer(state)
    ]
    return GameResponse(
        state=state_to_dict(state),
        legal_placements_by_offer=legal_by_offer,
    )


@router.get("/health")
def health_check() -> dict[str, str]:
    """Return a basic health status response.

    Returns:
        Dictionary with status set to ``"ok"``.
    """
    return {"status": "ok"}


@router.get("/tiles", response_model=TileCatalogResponse)
def get_tiles() -> TileCatalogResponse:
    """Return metadata for all River and base Carcassonne tile definitions.

    Returns:
        TileCatalogResponse mapping each tile_id to serialized metadata.
    """
    tiles = {
        tile_id: tile_def_to_dict(tile_def)
        for tile_id, tile_def in TILE_REGISTRY.items()
    }
    return TileCatalogResponse(tiles=tiles)


@router.get("/themes", response_model=ThemeListResponse)
def get_themes() -> ThemeListResponse:
    """Return the available theme pack IDs and the default theme.

    Returns:
        ThemeListResponse listing theme IDs and default_theme.
    """
    return ThemeListResponse(
        themes=list(list_themes()),
        default_theme=DEFAULT_THEME_ID,
    )


@router.get("/theme")
def get_theme(theme_id: str = DEFAULT_THEME_ID) -> dict[str, Any]:
    """Return the display strings and palette for the requested theme pack.

    Args:
        theme_id: Theme pack identifier to load.

    Returns:
        Parsed theme JSON dictionary.

    Raises:
        HTTPException: 400 for invalid theme_id or 404 if theme does not exist.
    """
    try:
        return load_theme(theme_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/game/new", response_model=GameResponse)
def create_game(payload: NewGameRequest) -> GameResponse:
    """Create a new stateless game from the requested configuration.

    Args:
        payload: New game configuration options.

    Returns:
        GameResponse containing the initialized state and legal offer placements.

    Raises:
        HTTPException: 400 if the configuration is invalid.
    """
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
    """Validate and apply an offer tile placement to the supplied game state.

    Args:
        payload: Current state and target offer tile placement parameters.

    Returns:
        GameResponse containing the updated state and legal offer placements.

    Raises:
        HTTPException: 400 if the state or placement is invalid.
    """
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
