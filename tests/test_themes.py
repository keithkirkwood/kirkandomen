import pytest

from engine.themes import DEFAULT_THEME_ID, list_themes, load_theme
from engine.types import (
    DevCardType,
    EncounterTrigger,
    HexType,
    ResourceType,
    VpCardType,
)


def test_default_theme_lists_and_covers_all_enums() -> None:
    themes = list_themes()
    assert DEFAULT_THEME_ID in themes

    theme = load_theme(DEFAULT_THEME_ID)
    assert theme["theme_id"] == DEFAULT_THEME_ID
    assert set(theme["vp_cards"].keys()) == {item.value for item in VpCardType}
    assert set(theme["hexes"].keys()) == {item.value for item in HexType}
    assert set(theme["resources"].keys()) == {item.value for item in ResourceType}
    assert set(theme["dev_cards"].keys()) == {item.value for item in DevCardType}
    assert set(theme["encounter_triggers"].keys()) == {
        item.value for item in EncounterTrigger
    }


def test_load_theme_rejects_invalid_and_missing_ids() -> None:
    with pytest.raises(ValueError, match="Invalid theme_id"):
        load_theme("../secret")
    with pytest.raises(FileNotFoundError, match="Theme not found"):
        load_theme("does_not_exist")
