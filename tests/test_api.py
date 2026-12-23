from fastapi.testclient import TestClient

from api.main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_tiles_catalog_endpoint() -> None:
    response = client.get("/api/tiles")
    assert response.status_code == 200
    tiles = response.json()["tiles"]
    assert "river_spring" in tiles
    assert "river_lake" in tiles
    assert "base_a" in tiles
    assert len(tiles) == 36


def test_theme_endpoints() -> None:
    list_resp = client.get("/api/themes")
    assert list_resp.status_code == 200
    assert "kirk_and_omen" in list_resp.json()["themes"]

    theme_resp = client.get("/api/theme")
    assert theme_resp.status_code == 200
    assert theme_resp.json()["title"] == "Kirk & Omen"

    missing_resp = client.get("/api/theme", params={"theme_id": "nonexistent"})
    assert missing_resp.status_code == 404

    invalid_resp = client.get("/api/theme", params={"theme_id": "../secret"})
    assert invalid_resp.status_code == 400


def test_new_game_and_place_tile_endpoints() -> None:
    create_resp = client.post(
        "/api/game/new",
        json={"player_count": 2, "seed": 42, "starting_dev_card": True},
    )
    assert create_resp.status_code == 200
    body = create_resp.json()
    state = body["state"]
    legal = body["legal_placements_by_offer"][0]
    assert len(legal) > 0

    first = legal[0]
    move_resp = client.post(
        "/api/game/place-tile",
        json={
            "state": state,
            "offer_index": 0,
            "x": first["x"],
            "y": first["y"],
            "rotation": first["rotation"],
        },
    )
    assert move_resp.status_code == 200
    assert len(move_resp.json()["state"]["board"]) == len(state["board"]) + 1

    bad_resp = client.post(
        "/api/game/place-tile",
        json={
            "state": state,
            "offer_index": 0,
            "x": 99,
            "y": 99,
            "rotation": 0,
        },
    )
    assert bad_resp.status_code == 400


def test_root_serves_frontend_index() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert '<div id="app"></div>' in response.text
