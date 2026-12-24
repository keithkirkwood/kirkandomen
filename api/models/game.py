"""Pydantic schemas for game setup, themes, tile catalog, and action endpoints."""

from typing import Any, Literal

from pydantic import BaseModel, Field


class NewGameRequest(BaseModel):
    """Request payload for creating a new game."""

    player_count: int = Field(default=2, ge=2, le=4)
    seed: int | None = None
    easy_mode: bool = False
    extra_objective_token: bool = False
    small_tile_stack: bool = False
    tight_hand_limit: bool = False
    starting_dev_card: bool = False
    faster_clock: bool = False


class PlaceTileRequest(BaseModel):
    """Request payload for placing a tile from the offer row onto the board."""

    state: dict[str, Any]
    offer_index: int = Field(ge=0, le=2)
    x: int
    y: int
    rotation: Literal[0, 90, 180, 270]


class ActionRequest(BaseModel):
    """Generic stateless action request carrying current state and parameters."""

    state: dict[str, Any]
    action: str
    params: dict[str, Any] = Field(default_factory=dict)


class PlacementOption(BaseModel):
    """A single legal placement coordinate and clockwise rotation."""

    x: int
    y: int
    rotation: int


class GameResponse(BaseModel):
    """Response payload containing serialized state and legal actions."""

    state: dict[str, Any]
    legal_placements_by_offer: list[list[PlacementOption]]
    legal_actions: dict[str, Any]


class TileCatalogResponse(BaseModel):
    """Response payload mapping tile_id to serialized TileDef metadata."""

    tiles: dict[str, dict[str, Any]]


class ThemeListResponse(BaseModel):
    """Response payload listing available theme packs."""

    themes: list[str]
    default_theme: str
