"""Core immutable types and directional helpers using Carcassonne/Catan names."""

from dataclasses import dataclass
from enum import StrEnum

VALID_ROTATIONS: tuple[int, ...] = (0, 90, 180, 270)


class Direction(StrEnum):
    """Cardinal directions matching screen/SVG coordinates (+x East, +y South)."""

    NORTH = "N"
    EAST = "E"
    SOUTH = "S"
    WEST = "W"


DIRECTIONS: tuple[Direction, ...] = (
    Direction.NORTH,
    Direction.EAST,
    Direction.SOUTH,
    Direction.WEST,
)


class EdgeType(StrEnum):
    """Carcassonne terrain type along a single tile edge."""

    FIELD = "field"
    ROAD = "road"
    CITY = "city"
    RIVER = "river"


class EncounterTrigger(StrEnum):
    """Carcassonne tile feature that triggers an encounter token on placement."""

    PENNANT = "pennant"
    CROSSROADS = "crossroads"
    MONASTERY = "monastery"


class PlayerColor(StrEnum):
    """Paired Carcassonne/Catan player colours."""

    RED = "red"
    BLUE = "blue"
    YELLOW = "yellow"
    GREEN = "green"


class VpCardType(StrEnum):
    """Catan Victory Point Development Card types used for starting roles/homes."""

    CHAPEL = "chapel"
    LIBRARY = "library"
    MARKET = "market"
    UNIVERSITY = "university"
    GREAT_HALL = "great_hall"


class HexType(StrEnum):
    """Catan terrain hex types used for player production boards."""

    MOUNTAINS = "mountains"
    FIELDS = "fields"
    FOREST = "forest"
    PASTURE = "pasture"
    HILLS = "hills"


class ResourceType(StrEnum):
    """Catan resource card types."""

    LUMBER = "lumber"
    BRICK = "brick"
    WOOL = "wool"
    GRAIN = "grain"
    ORE = "ore"


class DevCardType(StrEnum):
    """Catan Development Card types included in the action deck."""

    KNIGHT = "knight"
    ROAD_BUILDING = "road_building"
    YEAR_OF_PLENTY = "year_of_plenty"
    MONOPOLY = "monopoly"


class GamePhase(StrEnum):
    """Top-level round state machine phases."""

    START_OF_ROUND = "start_of_round"
    ROBBER_HAZARD = "robber_hazard"
    EXPLORATION = "exploration"
    PLAYER_TURNS = "player_turns"
    GAME_OVER = "game_over"


class GameOutcome(StrEnum):
    """Terminal result of a completed game."""

    NONE = "none"
    VICTORY = "victory"
    DEFEAT = "defeat"


@dataclass(frozen=True)
class Coord:
    """Immutable 2D grid coordinate (+x East, -y North, +y South)."""

    x: int
    y: int


@dataclass(frozen=True)
class TileDef:
    """Immutable definition of a Carcassonne map tile at rotation 0."""

    tile_id: str
    name: str
    edges: tuple[EdgeType, EdgeType, EdgeType, EdgeType]
    is_river: bool = False
    has_monastery: bool = False
    has_pennant: bool = False
    has_crossroads: bool = False
    has_printed_bridge: bool = False
    city_groups: tuple[tuple[Direction, ...], ...] = ()
    road_segments: tuple[tuple[str, str], ...] = ()
    river_segments: tuple[tuple[str, str], ...] = ()


def opposite_direction(direction: Direction) -> Direction:
    """Return the opposite cardinal direction."""
    match direction:
        case Direction.NORTH:
            return Direction.SOUTH
        case Direction.EAST:
            return Direction.WEST
        case Direction.SOUTH:
            return Direction.NORTH
        case Direction.WEST:
            return Direction.EAST


def rotate_direction(direction: Direction, rotation: int) -> Direction:
    """Rotate a cardinal direction clockwise by 0, 90, 180, or 270 degrees."""
    if rotation not in VALID_ROTATIONS:
        msg = f"Invalid rotation {rotation}; expected one of {VALID_ROTATIONS}"
        raise ValueError(msg)
    steps = rotation // 90
    idx = DIRECTIONS.index(direction)
    return DIRECTIONS[(idx + steps) % 4]


def step_coord(coord: Coord, direction: Direction) -> Coord:
    """Return the adjacent coordinate one step in the given direction."""
    match direction:
        case Direction.NORTH:
            return Coord(coord.x, coord.y - 1)
        case Direction.EAST:
            return Coord(coord.x + 1, coord.y)
        case Direction.SOUTH:
            return Coord(coord.x, coord.y + 1)
        case Direction.WEST:
            return Coord(coord.x - 1, coord.y)


def orthogonal_neighbors(coord: Coord) -> tuple[tuple[Direction, Coord], ...]:
    """Return (direction, neighbor_coord) pairs for all four orthogonal neighbors."""
    return tuple((direction, step_coord(coord, direction)) for direction in DIRECTIONS)


def hex_resource(hex_type: HexType) -> ResourceType:
    """Return the Catan resource produced by a terrain hex."""
    match hex_type:
        case HexType.MOUNTAINS:
            return ResourceType.ORE
        case HexType.FIELDS:
            return ResourceType.GRAIN
        case HexType.FOREST:
            return ResourceType.LUMBER
        case HexType.PASTURE:
            return ResourceType.WOOL
        case HexType.HILLS:
            return ResourceType.BRICK


def resource_for_die_face(face: int) -> ResourceType | None:
    """Return the resource for a 1-6 resource die face, or None for wild (6)."""
    match face:
        case 1:
            return ResourceType.LUMBER
        case 2:
            return ResourceType.BRICK
        case 3:
            return ResourceType.WOOL
        case 4:
            return ResourceType.GRAIN
        case 5:
            return ResourceType.ORE
        case 6:
            return None
        case _:
            msg = f"Invalid resource die face {face}; expected 1-6"
            raise ValueError(msg)
