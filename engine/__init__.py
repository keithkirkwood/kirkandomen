"""Pure, theme-neutral rules engine built on Carcassonne and Catan components."""

from engine.board import PlacedTile, can_place_tile, generate_river, legal_placements
from engine.config import GameConfig, PlayerSpec, validate_config
from engine.serialization import state_from_dict, state_to_dict, tile_def_to_dict
from engine.setup import (
    GameState,
    HexState,
    ObjectiveToken,
    PlayerState,
    blocked_encounter_coords,
    legal_placements_for_offer,
    new_game,
    place_offer_tile,
)
from engine.themes import DEFAULT_THEME_ID, list_themes, load_theme
from engine.tiles import TILE_REGISTRY, TileDataset, get_tile_def, load_tile_dataset
from engine.types import Coord, Direction, EdgeType, TileDef

__all__ = [
    "DEFAULT_THEME_ID",
    "TILE_REGISTRY",
    "Coord",
    "Direction",
    "EdgeType",
    "GameConfig",
    "GameState",
    "HexState",
    "ObjectiveToken",
    "PlacedTile",
    "PlayerSpec",
    "PlayerState",
    "TileDataset",
    "TileDef",
    "blocked_encounter_coords",
    "can_place_tile",
    "generate_river",
    "get_tile_def",
    "legal_placements",
    "legal_placements_for_offer",
    "list_themes",
    "load_theme",
    "load_tile_dataset",
    "new_game",
    "place_offer_tile",
    "state_from_dict",
    "state_to_dict",
    "tile_def_to_dict",
    "validate_config",
]
