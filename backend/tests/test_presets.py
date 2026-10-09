"""Пресеты загрузки."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from mymusic.db import Database
from mymusic.models import DownloadOptions
from mymusic.presets import PresetStore


@pytest.fixture()
def store(tmp_path):
    db = Database(tmp_path / "app.db")
    yield PresetStore(db)
    db.close()


def test_builtins_first(store):
    assert [p.id for p in store.list()][:3] == ["original", "mp3-320", "m4a"]
    assert store.get("mp3-320").options.format == "mp3"


def test_create_and_delete(store):
    preset = store.create("  Opus  ", DownloadOptions(format="opus"))
    assert preset.name == "Opus" and not preset.builtin
    assert store.get(preset.id).options.format == "opus"
    store.delete(preset.id)
    assert store.get(preset.id) is None


def test_builtin_cannot_be_deleted(store):
    with pytest.raises(ValueError):
        store.delete("original")


def test_unknown_delete(store):
    with pytest.raises(KeyError):
        store.delete("nope")


def test_empty_name(store):
    with pytest.raises(ValueError):
        store.create("   ", DownloadOptions())


def test_options_validated():
    with pytest.raises(ValidationError):
        DownloadOptions(format="wav")
