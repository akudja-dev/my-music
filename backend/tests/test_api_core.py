"""Ядро API: авторизация, origin, настройки, ключи, пресеты, события."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from mymusic.app import create_app


def raw_client(ctx, **kwargs) -> TestClient:
    return TestClient(create_app(ctx), **kwargs)


class TestAuth:
    def test_requires_token(self, ctx):
        with raw_client(ctx) as raw:
            assert raw.get("/api/health").status_code == 401

    def test_bearer_token(self, client):
        body = client.get("/api/health").json()
        assert body["version"] == "0.1.0"
        assert "ytdlp" in body

    def test_token_in_query(self, ctx, token):
        with raw_client(ctx) as raw:
            assert raw.get(f"/api/health?t={token}").status_code == 200

    def test_wrong_token(self, ctx):
        with raw_client(ctx, headers={"Authorization": "Bearer nope"}) as raw:
            assert raw.get("/api/health").status_code == 401

    def test_foreign_origin_rejected(self, client):
        assert client.get("/api/health", headers={"Origin": "https://evil.example"}).status_code == 403

    def test_app_origin_gets_cors(self, client):
        response = client.get("/api/health", headers={"Origin": "http://tauri.localhost"})
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == "http://tauri.localhost"

    def test_preflight_without_token(self, ctx):
        headers = {
            "Origin": "http://tauri.localhost",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization,content-type",
        }
        with raw_client(ctx) as raw:
            assert raw.options("/api/settings", headers=headers).status_code == 200


class TestSettingsApi:
    def test_roundtrip(self, client):
        assert client.put("/api/settings", json={"download": {"concurrency": 4}}).status_code == 200
        assert client.get("/api/settings").json()["download"]["concurrency"] == 4

    def test_invalid_value(self, client):
        assert client.put("/api/settings", json={"download": {"concurrency": 99}}).status_code == 422

    def test_unknown_field(self, client):
        assert client.put("/api/settings", json={"download": {"concurency": 2}}).status_code == 422

    def test_missing_library_root(self, client, tmp_path):
        response = client.put("/api/settings", json={"library": {"root": str(tmp_path / "nope")}})
        assert response.status_code == 422
        assert "не найдена" in response.json()["detail"]["message"]
        assert client.get("/api/settings").json()["library"]["root"] is None

    def test_library_root_creates_inbox(self, client, tmp_path):
        root = tmp_path / "Music"
        root.mkdir()
        assert client.put("/api/settings", json={"library": {"root": str(root)}}).status_code == 200
        assert (root / "_inbox").is_dir()

    def test_suggestions(self, client):
        body = client.get("/api/onboarding/suggestions").json()
        assert set(body) == {"library_root", "env_file", "contact_email"}

    def test_broken_template_rejected(self, client):
        response = client.put("/api/settings", json={"library": {"track_file": "{title"}})
        assert response.status_code == 422
        assert response.json()["detail"]["message"] == (
            "library.track_file: фигурные скобки не закрыты: у каждой { должна быть пара }"
        )
        assert client.get("/api/settings").json()["library"]["track_file"] == "{track:02d} - {title}"

    def test_template_preview(self, client):
        library = client.get("/api/settings").json()["library"]
        body = {name: library[name] for name in (
            "album_dir", "compilation_dir", "track_file", "multidisc_file", "loose_dir", "loose_file")}
        result = client.post("/api/library/preview", json=body).json()
        assert result["problems"] == []
        assert result["examples"][0] == {"kind": "album", "path": "Pink Floyd\\Animals (1977)\\02 - Dogs.flac"}


class TestSecretsApi:
    def test_set_and_status(self, client):
        response = client.put("/api/secrets", json={"lastfm_api_key": "lfm-key-123456"})
        assert response.json() == {"lastfm_api_key": True, "acoustid_api_key": False}
        assert client.get("/api/secrets/status").json()["lastfm_api_key"] is True

    def test_clear(self, client):
        client.put("/api/secrets", json={"lastfm_api_key": "lfm-key-123456"})
        assert client.put("/api/secrets", json={"lastfm_api_key": None}).json()["lastfm_api_key"] is False

    def test_unknown_name(self, client):
        assert client.put("/api/secrets", json={"password": "x"}).status_code == 422

    def test_import_env(self, client, tmp_path):
        env = tmp_path / ".env"
        env.write_text("LASTFM_API_KEY=abc123456\nACOUSTID_API_KEY=\n", encoding="utf-8")
        body = client.post("/api/secrets/import-env", json={"path": str(env)}).json()
        assert body["imported"] == ["lastfm_api_key"]
        assert body["status"]["lastfm_api_key"] is True

    def test_import_env_missing_file(self, client, tmp_path):
        assert client.post("/api/secrets/import-env", json={"path": str(tmp_path / "no.env")}).status_code == 404

    def test_verify(self, client, ctx):
        ctx.http_json = lambda url, params: {"artist": {}} if "audioscrobbler" in url else {"status": "ok"}
        client.put("/api/secrets", json={"lastfm_api_key": "lfm-key-123456", "acoustid_api_key": "acid-key-1234"})
        assert client.post("/api/secrets/verify").json() == {"lastfm": "ok", "acoustid": "ok"}


class TestPresetsApi:
    def test_builtins(self, client):
        assert [p["id"] for p in client.get("/api/presets").json()][:3] == ["original", "mp3-320", "m4a"]

    def test_create_and_delete(self, client):
        response = client.post("/api/presets", json={"name": "Opus", "options": {"format": "opus"}})
        assert response.status_code == 201
        assert client.delete(f"/api/presets/{response.json()['id']}").status_code == 204

    def test_builtin_conflict(self, client):
        assert client.delete("/api/presets/original").status_code == 409

    def test_unknown(self, client):
        assert client.delete("/api/presets/nope").status_code == 404

    def test_invalid_options(self, client):
        assert client.post("/api/presets", json={"name": "X", "options": {"format": "wav"}}).status_code == 422


class TestEvents:
    def test_websocket_requires_token(self, ctx):
        with raw_client(ctx) as raw:
            with pytest.raises(WebSocketDisconnect):
                with raw.websocket_connect("/ws") as ws:
                    ws.receive_json()

    def test_websocket_receives_published(self, client, ctx, token):
        with client.websocket_connect(f"/ws?t={token}") as ws:
            assert ws.receive_json()["type"] == "hello"
            ctx.bus.publish("decisions", {"count": 3})
            message = ws.receive_json()
        assert message["type"] == "decisions"
        assert message["data"] == {"count": 3}

    def test_settings_change_is_published(self, client, token):
        with client.websocket_connect(f"/ws?t={token}") as ws:
            ws.receive_json()
            client.put("/api/settings", json={"appearance": {"theme": "dark"}})
            message = ws.receive_json()
        assert message["type"] == "settings"
        assert message["data"]["appearance"]["theme"] == "dark"


def test_restart_requests_exit(client, ctx):
    assert client.post("/api/system/restart").json() == {"ok": True}
    assert ctx.exit_codes == [75]


class TestErrorShape:
    """detail всегда code/message/action: клиенту не нужно различать строку и словарь."""

    @pytest.mark.parametrize("method,path", [
        ("GET", "/api/jobs/missing"),
        ("GET", "/api/probe/missing"),
        ("GET", "/api/files/audio?path=C:/Windows/win.ini"),
        ("POST", "/api/tools/nope/install"),
        ("DELETE", "/api/presets/nope"),
        ("POST", "/api/organize/runs/missing/cancel"),
        ("GET", "/api/organize/journals/nope.jsonl"),
    ])
    def test_error_detail_is_error_info(self, client, method, path):
        response = client.request(method, path)
        assert response.status_code >= 400
        detail = response.json()["detail"]
        assert isinstance(detail, dict)
        assert isinstance(detail["code"], str) and detail["code"]
        assert isinstance(detail["message"], str) and detail["message"]
        assert detail.get("action") is None or isinstance(detail["action"], str)

    def test_websocket_close_codes(self, ctx):
        with raw_client(ctx) as raw:
            with pytest.raises(WebSocketDisconnect) as denied:
                with raw.websocket_connect("/ws") as ws:
                    ws.receive_json()
            assert denied.value.code == 4401
            with pytest.raises(WebSocketDisconnect) as foreign:
                with raw.websocket_connect("/ws", headers={"Origin": "https://evil.example"}) as ws:
                    ws.receive_json()
            assert foreign.value.code == 4403
