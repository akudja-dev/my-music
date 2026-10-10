"""SQLite приложения и миграции."""

from __future__ import annotations

import pytest

from mymusic.db import MIGRATIONS, Database

TABLES = {"settings", "presets", "jobs", "job_items", "archive", "decisions", "runs"}


def test_migrations_create_schema(tmp_path):
    db = Database(tmp_path / "app.db")
    names = {row["name"] for row in db.query("SELECT name FROM sqlite_master WHERE type='table'")}
    assert TABLES <= names
    assert db.query_one("PRAGMA user_version")[0] == len(MIGRATIONS)
    db.close()


def test_reopen_keeps_data(tmp_path):
    db = Database(tmp_path / "app.db")
    db.execute("INSERT INTO settings(key, value) VALUES('a', '1')")
    db.close()
    again = Database(tmp_path / "app.db")
    assert again.query_one("SELECT value FROM settings WHERE key='a'")["value"] == "1"
    assert again.query_one("PRAGMA user_version")[0] == len(MIGRATIONS)
    again.close()


def test_upgrade_keeps_jobs_visible(tmp_path, monkeypatch):
    import mymusic.db as module

    monkeypatch.setattr(module, "MIGRATIONS", MIGRATIONS[:1])
    old = module.Database(tmp_path / "app.db")
    old.execute(
        "INSERT INTO jobs(id, created_at, updated_at, source_url, title, kind, mode, options, folder, state) "
        "VALUES('j', 't', 't', 's', 'T', 'single', 'tracks', '{}', '', 'done')"
    )
    old.close()
    monkeypatch.setattr(module, "MIGRATIONS", MIGRATIONS)
    db = Database(tmp_path / "app.db")
    assert db.query_one("SELECT hidden FROM jobs WHERE id = 'j'")["hidden"] == 0
    assert db.query_one("PRAGMA user_version")[0] == len(MIGRATIONS)
    db.close()


def test_transaction_rolls_back(tmp_path):
    db = Database(tmp_path / "app.db")
    with pytest.raises(RuntimeError):
        with db.transaction() as conn:
            conn.execute("INSERT INTO settings(key, value) VALUES('b', '2')")
            raise RuntimeError("boom")
    assert db.query_one("SELECT value FROM settings WHERE key='b'") is None
    db.close()
