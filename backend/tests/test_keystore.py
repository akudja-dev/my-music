"""Ключи API: хранение, импорт из .env, проверка."""

from __future__ import annotations

import pytest

from mymusic import keystore
from mymusic.keycheck import verify_acoustid, verify_lastfm
from mymusic.keystore import (
    KeyringSecretStore,
    MemorySecretStore,
    import_env,
    secrets_status,
    validate_name,
)


def test_memory_store_roundtrip():
    store = MemorySecretStore()
    store.set("lastfm_api_key", "abc")
    assert store.get("lastfm_api_key") == "abc"
    store.set("lastfm_api_key", None)
    assert store.get("lastfm_api_key") is None


def test_status():
    store = MemorySecretStore({"acoustid_api_key": "k"})
    assert secrets_status(store) == {"lastfm_api_key": False, "acoustid_api_key": True}


def test_validate_name():
    validate_name("lastfm_api_key")
    with pytest.raises(KeyError):
        validate_name("password")


def test_import_env(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# comment\nLASTFM_API_KEY=abc123456\nACOUSTID_API_KEY=\n", encoding="utf-8")
    store = MemorySecretStore()
    assert import_env(store, env) == ["lastfm_api_key"]
    assert store.get("lastfm_api_key") == "abc123456"


def test_keyring_store_uses_service(monkeypatch):
    import keyring

    data = {}
    monkeypatch.setattr(keyring, "get_password", lambda service, name: data.get((service, name)))
    monkeypatch.setattr(keyring, "set_password", lambda service, name, value: data.__setitem__((service, name), value))
    monkeypatch.setattr(keyring, "delete_password", lambda service, name: data.pop((service, name)))
    store = KeyringSecretStore()
    store.set("acoustid_api_key", "secret")
    assert data == {(keystore.SERVICE, "acoustid_api_key"): "secret"}
    assert store.get("acoustid_api_key") == "secret"
    store.set("acoustid_api_key", None)
    assert store.get("acoustid_api_key") is None


class TestVerify:
    def test_lastfm(self):
        assert verify_lastfm(None) == "missing"
        assert verify_lastfm("k", lambda url, params: {"error": 10, "message": "Invalid API key"}) == "invalid"
        assert verify_lastfm("k", lambda url, params: {"artist": {"name": "Cher"}}) == "ok"
        assert verify_lastfm("k", lambda url, params: None) == "error"

    def test_acoustid(self):
        assert verify_acoustid("") == "missing"
        assert verify_acoustid("k", lambda url, params: {"status": "ok", "results": []}) == "ok"
        bad = {"status": "error", "error": {"code": 4, "message": "invalid API key"}}
        assert verify_acoustid("k", lambda url, params: bad) == "invalid"
        assert verify_acoustid("k", lambda url, params: {"status": "error", "error": {"code": 3}}) == "error"
