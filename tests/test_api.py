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


def test_full_round_action_flow_via_api() -> None:
    create_resp = client.post(
        "/api/game/new",
        json={"player_count": 2, "seed": 42, "starting_dev_card": True},
    )
    assert create_resp.status_code == 200
    body = create_resp.json()
    assert body["state"]["phase"] == "start_of_round"
    assert body["legal_actions"]["can_start_round"] is True

    start_resp = client.post(
        "/api/game/action",
        json={"state": body["state"], "action": "start_round"},
    )
    assert start_resp.status_code == 200
    body = start_resp.json()
    assert body["state"]["phase"] == "exploration"
    assert len(body["state"]["resource_dice"]) == 2
    assert len(body["legal_placements_by_offer"][0]) > 0

    for _ in range(2):
        first = body["legal_placements_by_offer"][0][0]
        place_resp = client.post(
            "/api/game/place-tile",
            json={
                "state": body["state"],
                "offer_index": 0,
                "x": first["x"],
                "y": first["y"],
                "rotation": first["rotation"],
            },
        )
        assert place_resp.status_code == 200
        body = place_resp.json()

    assert body["state"]["phase"] == "player_turns"
    assert body["state"]["actions_remaining"] == 2
    assert body["legal_actions"]["can_channel"] is True

    bad_resp = client.post(
        "/api/game/action",
        json={"state": body["state"], "action": "nonexistent"},
    )
    assert bad_resp.status_code == 400


def test_root_serves_frontend_index() -> None:
    response = client.get("/")
    assert response.status_code == 200
    assert '<div id="app"></div>' in response.text
