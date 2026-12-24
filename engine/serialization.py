"""Pure JSON-compatible serialization helpers for game state and tiles."""

from typing import Any

from engine.board import PlacedTile
from engine.config import GameConfig, PlayerSpec
from engine.setup import GameState, HexState, ObjectiveToken, PlayerState
from engine.tiles import encounter_trigger
from engine.types import (
    Coord,
    DevCardType,
    HexType,
    PlayerColor,
    ResourceType,
    TileDef,
    VpCardType,
)


def tile_def_to_dict(tile_def: TileDef) -> dict[str, Any]:
    """Serialize a TileDef into a JSON-compatible dictionary.

    Args:
        tile_def: Tile definition to serialize.

    Returns:
        JSON-serializable dictionary describing the tile.
    """
    trigger = encounter_trigger(tile_def)
    return {
        "tile_id": tile_def.tile_id,
        "name": tile_def.name,
        "edges": [edge.value for edge in tile_def.edges],
        "is_river": tile_def.is_river,
        "has_monastery": tile_def.has_monastery,
        "has_pennant": tile_def.has_pennant,
        "has_crossroads": tile_def.has_crossroads,
        "has_printed_bridge": tile_def.has_printed_bridge,
        "encounter_trigger": trigger.value if trigger is not None else None,
        "city_groups": [[d.value for d in group] for group in tile_def.city_groups],
        "road_segments": [list(seg) for seg in tile_def.road_segments],
        "river_segments": [list(seg) for seg in tile_def.river_segments],
    }


def _coord_to_dict(coord: Coord) -> dict[str, int]:
    return {"x": coord.x, "y": coord.y}


def _coord_from_dict(data: dict[str, Any]) -> Coord:
    return Coord(x=int(data["x"]), y=int(data["y"]))


def _player_spec_to_dict(spec: PlayerSpec) -> dict[str, Any]:
    return {
        "name": spec.name,
        "color": spec.color.value,
        "vp_card": spec.vp_card.value,
        "hexes": [hex_type.value for hex_type in spec.hexes],
    }


def _player_spec_from_dict(data: dict[str, Any]) -> PlayerSpec:
    hexes = tuple(HexType(item) for item in data["hexes"])
    if len(hexes) != 2:
        msg = "Each PlayerSpec must have exactly 2 hexes"
        raise ValueError(msg)
    return PlayerSpec(
        name=str(data["name"]),
        color=PlayerColor(data["color"]),
        vp_card=VpCardType(data["vp_card"]),
        hexes=(hexes[0], hexes[1]),
    )


def _config_to_dict(config: GameConfig) -> dict[str, Any]:
    return {
        "player_count": config.player_count,
        "player_specs": [_player_spec_to_dict(spec) for spec in config.player_specs],
        "seed": config.seed,
        "easy_mode": config.easy_mode,
        "extra_objective_token": config.extra_objective_token,
        "small_tile_stack": config.small_tile_stack,
        "tight_hand_limit": config.tight_hand_limit,
        "starting_dev_card": config.starting_dev_card,
        "faster_clock": config.faster_clock,
    }


def _config_from_dict(data: dict[str, Any]) -> GameConfig:
    return GameConfig(
        player_count=int(data["player_count"]),
        player_specs=tuple(
            _player_spec_from_dict(item) for item in data.get("player_specs", [])
        ),
        seed=int(data["seed"]) if data.get("seed") is not None else None,
        easy_mode=bool(data.get("easy_mode", False)),
        extra_objective_token=bool(data.get("extra_objective_token", False)),
        small_tile_stack=bool(data.get("small_tile_stack", False)),
        tight_hand_limit=bool(data.get("tight_hand_limit", False)),
        starting_dev_card=bool(data.get("starting_dev_card", False)),
        faster_clock=bool(data.get("faster_clock", False)),
    )


def _placed_tile_to_dict(tile: PlacedTile) -> dict[str, Any]:
    return {
        "coord": _coord_to_dict(tile.coord),
        "tile_id": tile.tile_id,
        "rotation": tile.rotation,
        "river_index": tile.river_index,
        "home_owner": tile.home_owner.value if tile.home_owner is not None else None,
        "has_bridge": tile.has_bridge,
        "is_depleted": tile.is_depleted,
        "settlement_owner": (
            tile.settlement_owner.value if tile.settlement_owner is not None else None
        ),
        "encounter_token": tile.encounter_token,
        "encounter_revealed": tile.encounter_revealed,
    }


def _placed_tile_from_dict(data: dict[str, Any]) -> PlacedTile:
    return PlacedTile(
        coord=_coord_from_dict(data["coord"]),
        tile_id=str(data["tile_id"]),
        rotation=int(data["rotation"]),
        river_index=(
            int(data["river_index"]) if data.get("river_index") is not None else None
        ),
        home_owner=(
            PlayerColor(data["home_owner"])
            if data.get("home_owner") is not None
            else None
        ),
        has_bridge=bool(data.get("has_bridge", False)),
        is_depleted=bool(data.get("is_depleted", False)),
        settlement_owner=(
            PlayerColor(data["settlement_owner"])
            if data.get("settlement_owner") is not None
            else None
        ),
        encounter_token=(
            int(data["encounter_token"])
            if data.get("encounter_token") is not None
            else None
        ),
        encounter_revealed=bool(data.get("encounter_revealed", False)),
    )


def _hex_to_dict(hex_state: HexState) -> dict[str, Any]:
    return {
        "hex_type": hex_state.hex_type.value,
        "standing_meeples": hex_state.standing_meeples,
        "fatigued_meeples": hex_state.fatigued_meeples,
        "has_city": hex_state.has_city,
    }


def _hex_from_dict(data: dict[str, Any]) -> HexState:
    return HexState(
        hex_type=HexType(data["hex_type"]),
        standing_meeples=int(data["standing_meeples"]),
        fatigued_meeples=int(data["fatigued_meeples"]),
        has_city=bool(data.get("has_city", False)),
    )


def _player_to_dict(player: PlayerState) -> dict[str, Any]:
    return {
        "name": player.name,
        "color": player.color.value,
        "vp_card": player.vp_card.value,
        "coord": _coord_to_dict(player.coord),
        "home_coord": _coord_to_dict(player.home_coord),
        "hexes": [_hex_to_dict(hex_state) for hex_state in player.hexes],
        "reserve_meeples": player.reserve_meeples,
        "resources": [resource.value for resource in player.resources],
        "dev_cards": [card.value for card in player.dev_cards],
        "home_perk_used": player.home_perk_used,
    }


def _player_from_dict(data: dict[str, Any]) -> PlayerState:
    return PlayerState(
        name=str(data["name"]),
        color=PlayerColor(data["color"]),
        vp_card=VpCardType(data["vp_card"]),
        coord=_coord_from_dict(data["coord"]),
        home_coord=_coord_from_dict(data["home_coord"]),
        hexes=tuple(_hex_from_dict(item) for item in data["hexes"]),
        reserve_meeples=int(data["reserve_meeples"]),
        resources=tuple(ResourceType(item) for item in data["resources"]),
        dev_cards=tuple(DevCardType(item) for item in data["dev_cards"]),
        home_perk_used=bool(data.get("home_perk_used", False)),
    )


def _objective_token_to_dict(token: ObjectiveToken) -> dict[str, Any]:
    return {
        "token_id": token.token_id,
        "value": token.value,
        "is_sealed": token.is_sealed,
        "is_revealed": token.is_revealed,
        "cleared_encounters": list(token.cleared_encounters),
    }


def _objective_token_from_dict(data: dict[str, Any]) -> ObjectiveToken:
    return ObjectiveToken(
        token_id=str(data["token_id"]),
        value=int(data["value"]),
        is_sealed=bool(data.get("is_sealed", True)),
        is_revealed=bool(data.get("is_revealed", False)),
        cleared_encounters=tuple(
            int(item) for item in data.get("cleared_encounters", [])
        ),
    )


def state_to_dict(state: GameState) -> dict[str, Any]:
    """Serialize a GameState into a JSON-compatible dictionary.

    Args:
        state: Immutable game state snapshot to serialize.

    Returns:
        JSON-serializable dictionary representation of state.
    """
    return {
        "config": _config_to_dict(state.config),
        "seed": state.seed,
        "round_number": state.round_number,
        "phase": state.phase,
        "board": [_placed_tile_to_dict(tile) for tile in state.board],
        "players": [_player_to_dict(player) for player in state.players],
        "robber_coord": _coord_to_dict(state.robber_coord),
        "tile_offer": list(state.tile_offer),
        "tile_stack": list(state.tile_stack),
        "objective_tokens": [
            _objective_token_to_dict(token) for token in state.objective_tokens
        ],
        "encounter_pool": list(state.encounter_pool),
        "dev_deck": [card.value for card in state.dev_deck],
        "first_player_index": state.first_player_index,
        "active_player_index": state.active_player_index,
    }


def state_from_dict(data: dict[str, Any]) -> GameState:
    """Deserialize a GameState from a JSON-compatible dictionary.

    Args:
        data: Serialized game state dictionary.

    Returns:
        Reconstructed immutable GameState instance.
    """
    return GameState(
        config=_config_from_dict(data["config"]),
        seed=int(data["seed"]),
        round_number=int(data["round_number"]),
        phase=str(data["phase"]),
        board=tuple(_placed_tile_from_dict(item) for item in data["board"]),
        players=tuple(_player_from_dict(item) for item in data["players"]),
        robber_coord=_coord_from_dict(data["robber_coord"]),
        tile_offer=tuple(str(item) for item in data["tile_offer"]),
        tile_stack=tuple(str(item) for item in data["tile_stack"]),
        objective_tokens=tuple(
            _objective_token_from_dict(item) for item in data["objective_tokens"]
        ),
        encounter_pool=tuple(int(item) for item in data["encounter_pool"]),
        dev_deck=tuple(DevCardType(item) for item in data["dev_deck"]),
        first_player_index=int(data["first_player_index"]),
        active_player_index=int(data["active_player_index"]),
    )
