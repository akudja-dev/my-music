"""Модель настроек и хранение."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from mymusic.db import Database
from mymusic.settings import (
    Settings,
    SettingsStore,
    check_library,
    deep_merge,
    ensure_inbox,
)


@pytest.fixture()
def db(tmp_path):
    database = Database(tmp_path / "app.db")
    yield database
    database.close()


def make_store(db, **kwargs) -> SettingsStore:
    return SettingsStore(db, defaults_factory=Settings, **kwargs)


def test_defaults(db):
    settings = make_store(db).get()
    assert settings.download.concurrency == 3
    assert settings.library.root is None
    assert settings.organize.auto_organize is True
    assert settings.library.inbox_name == "_inbox"


def test_update_merges_and_persists(db):
    store = make_store(db)
    store.update({"download": {"concurrency": 5}})
    assert store.get().download.concurrency == 5
    assert store.get().download.sponsorblock is True
    assert make_store(db).get().download.concurrency == 5


def test_invalid_value_rejected(db):
    store = make_store(db)
    with pytest.raises(ValidationError):
        store.update({"download": {"concurrency": 50}})
    assert store.get().download.concurrency == 3


def test_unknown_key_rejected(db):
    with pytest.raises(ValidationError):
        make_store(db).update({"download": {"concurency": 2}})


def test_thresholds_order(db):
    with pytest.raises(ValidationError):
        make_store(db).update({"organize": {"auto_accept": 0.5, "ask_below": 0.6}})


def test_on_change_called(db):
    seen = []
    make_store(db, on_change=seen.append).update({"appearance": {"theme": "dark"}})
    assert seen[0].appearance.theme == "dark"


def test_get_returns_copy(db):
    store = make_store(db)
    settings = store.get()
    settings.download.concurrency = 7
    assert store.get().download.concurrency == 3


def test_stale_stored_settings_are_tolerated(db):
    db.execute(
        "INSERT INTO settings(key, value) VALUES('settings', ?)",
        ('{"download": {"concurrency": 4, "removed_field": 1}, "gone": {}}',),
    )
    settings = make_store(db).get()
    assert settings.download.concurrency == 4
    assert settings.organize.auto_accept == 0.85


def test_deep_merge():
    assert deep_merge({"a": {"b": 1, "c": 2}}, {"a": {"c": 3}}) == {"a": {"b": 1, "c": 3}}


def test_check_library_and_inbox(tmp_path):
    settings = Settings()
    assert check_library(settings) is None
    settings.library.root = str(tmp_path / "missing")
    assert "не найдена" in check_library(settings)
    settings.library.root = str(tmp_path)
    assert check_library(settings) is None
    assert ensure_inbox(settings) == tmp_path / "_inbox"
    assert (tmp_path / "_inbox").is_dir()
