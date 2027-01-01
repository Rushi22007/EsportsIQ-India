import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app

client = TestClient(app)


def test_health_identifies_bgmi():
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "game": "BGMI"}


def test_dashboard_includes_core_platform_data():
    response = client.get("/api/dashboard")
    data = response.json()

    assert response.status_code == 200
    assert data["player"]["rank"] == "Conqueror"
    assert len(data["metrics"]) == 4
    assert data["matches"]
    assert data["roster"]
    assert data["tournaments"]
    assert data["leaderboard"]
    assert data["coaching"]["title"]


def test_live_websocket_requires_explicit_consent():
    with pytest.raises(WebSocketDisconnect) as disconnect:
        with client.websocket_connect("/ws/live?consent=false"):
            pass

    assert disconnect.value.code == 1008


def test_consented_live_websocket_only_accepts_session_controls():
    with client.websocket_connect("/ws/live?consent=true") as websocket:
        assert websocket.receive_json() == {"type": "session_ready", "game": "BGMI"}
        websocket.send_json({"type": "ping"})
        assert websocket.receive_json() == {"type": "session_active"}
        websocket.send_json({"type": "video"})
        assert websocket.receive_json()["type"] == "unsupported"
