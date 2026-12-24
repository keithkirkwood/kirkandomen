"""Theme-neutral game configuration and difficulty tuning calculations."""

from dataclasses import dataclass, replace

from engine.types import HexType, PlayerColor, VpCardType


@dataclass(frozen=True)
class PlayerSpec:
    """Setup configuration for a single player."""

    name: str
    color: PlayerColor
    vp_card: VpCardType
    hexes: tuple[HexType, HexType]


@dataclass(frozen=True)
class GameConfig:
    """Per-game configuration including all difficulty tuning flags."""

    player_count: int = 2
    player_specs: tuple[PlayerSpec, ...] = ()
    seed: int | None = None
    easy_mode: bool = False
    extra_objective_token: bool = False
    small_tile_stack: bool = False
    tight_hand_limit: bool = False
    starting_dev_card: bool = False
    faster_clock: bool = False


_DEFAULT_PLAYER_SPECS: tuple[PlayerSpec, ...] = (
    PlayerSpec(
        name="Player 1",
        color=PlayerColor.RED,
        vp_card=VpCardType.CHAPEL,
        hexes=(HexType.MOUNTAINS, HexType.FIELDS),
    ),
    PlayerSpec(
        name="Player 2",
        color=PlayerColor.BLUE,
        vp_card=VpCardType.GREAT_HALL,
        hexes=(HexType.FOREST, HexType.PASTURE),
    ),
    PlayerSpec(
        name="Player 3",
        color=PlayerColor.YELLOW,
        vp_card=VpCardType.MARKET,
        hexes=(HexType.HILLS, HexType.FIELDS),
    ),
    PlayerSpec(
        name="Player 4",
        color=PlayerColor.GREEN,
        vp_card=VpCardType.UNIVERSITY,
        hexes=(HexType.MOUNTAINS, HexType.PASTURE),
    ),
)


def default_player_specs(player_count: int) -> tuple[PlayerSpec, ...]:
    """Return default distinct player specs for the requested player count (2-4).

    Args:
        player_count: Number of players (2, 3, or 4).

    Returns:
        Tuple of default PlayerSpec objects.

    Raises:
        ValueError: If player_count is not between 2 and 4.
    """
    if player_count not in {2, 3, 4}:
        msg = f"player_count must be between 2 and 4, got {player_count}"
        raise ValueError(msg)
    return _DEFAULT_PLAYER_SPECS[:player_count]


def validate_config(config: GameConfig) -> GameConfig:
    """Validate and normalize a GameConfig, populating default specs if omitted.

    Args:
        config: Raw game configuration to validate.

    Returns:
        Validated GameConfig with explicit player_specs populated.

    Raises:
        ValueError: If player count, uniqueness, or hex constraints are violated.
    """
    if config.player_count not in {2, 3, 4}:
        msg = f"player_count must be between 2 and 4, got {config.player_count}"
        raise ValueError(msg)
    specs = (
        config.player_specs
        if config.player_specs
        else default_player_specs(config.player_count)
    )
    if len(specs) != config.player_count:
        msg = f"Expected {config.player_count} player_specs, got {len(specs)}"
        raise ValueError(msg)
    if len({spec.color for spec in specs}) != len(specs):
        msg = "Each player must have a unique colour"
        raise ValueError(msg)
    if len({spec.vp_card for spec in specs}) != len(specs):
        msg = "Each player must have a unique VP card"
        raise ValueError(msg)
    if any(len(set(spec.hexes)) != 2 for spec in specs):
        msg = "Each player must choose 2 distinct terrain hexes"
        raise ValueError(msg)
    return replace(config, player_specs=specs)


def tile_stack_size(config: GameConfig) -> int:
    """Return the initial tile stack size (including the 3 offer tiles).

    Args:
        config: Game configuration controlling player count and stack size.

    Returns:
        Total number of tiles dealt into the offer row and draw stack.

    Raises:
        ValueError: If config.player_count is unsupported.
    """
    match config.player_count:
        case 2:
            base = 28
        case 3:
            base = 36
        case 4:
            base = 44
        case _:
            msg = f"Unsupported player_count: {config.player_count}"
            raise ValueError(msg)
    return base - (6 if config.small_tile_stack else 0)


def objective_token_count(config: GameConfig) -> int:
    """Return the number of objective tokens placed on the side display.

    Args:
        config: Game configuration controlling player count and extra token flag.

    Returns:
        Number of sealed objective tokens created during setup.
    """
    return config.player_count + (1 if config.extra_objective_token else 0)


def robber_rating(config: GameConfig) -> int:
    """Return the robber's encounter difficulty rating.

    Args:
        config: Game configuration containing player_count.

    Returns:
        8 for 2 players, or 9 for 3-4 players.
    """
    return 8 if config.player_count == 2 else 9


def hand_limit(config: GameConfig, vp_card: VpCardType) -> int:
    """Return the end-of-turn resource card hand limit for a VP card.

    Args:
        config: Game configuration containing tight_hand_limit.
        vp_card: Player's Victory Point card role.

    Returns:
        Maximum resource cards retained at end of turn.
    """
    base = 6 if config.tight_hand_limit else 7
    return base + (2 if vp_card == VpCardType.MARKET else 0)


def dev_card_limit(vp_card: VpCardType) -> int:
    """Return the maximum number of development cards a VP card may hold.

    Args:
        vp_card: Player's Victory Point card role.

    Returns:
        3 for UNIVERSITY, or 2 for all other VP cards.
    """
    return 3 if vp_card == VpCardType.UNIVERSITY else 2
