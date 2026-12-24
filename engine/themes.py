"""Loader for data-driven theme packs mapping internal IDs to display text."""

import json
import re
from pathlib import Path
from typing import Any

DEFAULT_THEMES_DIR: Path = Path(__file__).resolve().parent / "data" / "themes"
DEFAULT_THEME_ID = "kirk_and_omen"
_SAFE_THEME_ID_RE = re.compile(r"^[a-z0-9_-]+$")


def list_themes(themes_dir: Path = DEFAULT_THEMES_DIR) -> tuple[str, ...]:
    """Return sorted theme identifiers available in themes_dir.

    Args:
        themes_dir: Directory containing theme JSON files.

    Returns:
        Sorted tuple of theme IDs derived from JSON filenames.
    """
    if not themes_dir.exists():
        return ()
    return tuple(sorted(path.stem for path in themes_dir.glob("*.json")))


def load_theme(
    theme_id: str = DEFAULT_THEME_ID,
    themes_dir: Path = DEFAULT_THEMES_DIR,
) -> dict[str, Any]:
    """Load a theme JSON definition by its validated identifier.

    Args:
        theme_id: Theme pack identifier matching ``[a-z0-9_-]+``.
        themes_dir: Directory containing theme JSON files.

    Returns:
        Parsed theme JSON dictionary.

    Raises:
        ValueError: If theme_id contains invalid characters.
        FileNotFoundError: If no matching theme JSON file exists.
    """
    if not _SAFE_THEME_ID_RE.match(theme_id):
        msg = f"Invalid theme_id: {theme_id!r}"
        raise ValueError(msg)
    theme_path = themes_dir / f"{theme_id}.json"
    if not theme_path.is_file():
        msg = f"Theme not found: {theme_id!r}"
        raise FileNotFoundError(msg)
    data: dict[str, Any] = json.loads(theme_path.read_text(encoding="utf-8"))
    return data
