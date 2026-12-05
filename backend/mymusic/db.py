"""SQLite приложения: одно соединение на процесс под замком, миграции по версии.

Соединение общее для всех потоков (check_same_thread=False), доступ
сериализуется RLock. Схема меняется только добавлением новой миграции
в конец MIGRATIONS: номер версии хранится в PRAGMA user_version.
"""

from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional

MIGRATIONS: list[str] = [
    """
    CREATE TABLE settings(
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    CREATE TABLE presets(
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        options    TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    CREATE TABLE jobs(
        id               TEXT PRIMARY KEY,
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL,
        source_url       TEXT NOT NULL,
        title            TEXT NOT NULL,
        subtitle         TEXT,
        thumbnail        TEXT,
        kind             TEXT NOT NULL,
        mode             TEXT NOT NULL,
        options          TEXT NOT NULL,
        album            TEXT,
        folder           TEXT NOT NULL,
        state            TEXT NOT NULL,
        error            TEXT,
        error_code       TEXT,
        organize_state   TEXT,
        organize_summary TEXT,
        journal          TEXT
    );
    CREATE TABLE job_items(
        id               TEXT PRIMARY KEY,
        job_id           TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        idx              INTEGER NOT NULL,
        url              TEXT NOT NULL,
        extractor        TEXT,
        video_id         TEXT,
        title            TEXT,
        tags             TEXT NOT NULL,
        cover_url        TEXT,
        duration         REAL,
        state            TEXT NOT NULL,
        progress         REAL NOT NULL DEFAULT 0,
        downloaded_bytes INTEGER,
        total_bytes      INTEGER,
        speed            REAL,
        eta              REAL,
        file_path        TEXT,
        final_path       TEXT,
        organize_note    TEXT,
        error            TEXT,
        error_code       TEXT,
        updated_at       TEXT NOT NULL
    );
    CREATE INDEX job_items_job ON job_items(job_id, idx);
    CREATE TABLE archive(
        extractor     TEXT NOT NULL,
        video_id      TEXT NOT NULL,
        item_id       TEXT,
        path          TEXT,
        downloaded_at TEXT NOT NULL,
        PRIMARY KEY(extractor, video_id)
    );
    CREATE TABLE decisions(
        group_id   TEXT PRIMARY KEY,
        job_id     TEXT,
        files      TEXT NOT NULL,
        title      TEXT,
        created_at TEXT NOT NULL,
        state      TEXT NOT NULL
    );
    CREATE TABLE runs(
        journal    TEXT PRIMARY KEY,
        source     TEXT NOT NULL,
        job_id     TEXT,
        title      TEXT,
        root       TEXT,
        created_at TEXT NOT NULL,
        counts     TEXT,
        undone_at  TEXT
    );
    """,
    # Убранное из очереди задание скрывается, а не удаляется: на его треках
    # держатся история загрузок и источник файлов во «Входящих».
    """
    ALTER TABLE jobs ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
    """,
    # Индекс медиатеки: теги файлов и лениво посчитанные отпечатки. Трек, который
    # пользователь качает повторно сознательно, отпечатком не проверяется.
    """
    CREATE TABLE collection_files(
        root        TEXT NOT NULL,
        rel         TEXT NOT NULL,
        size        INTEGER NOT NULL,
        mtime       REAL NOT NULL,
        artist      TEXT,
        albumartist TEXT,
        album       TEXT,
        title       TEXT,
        duration    REAL,
        fingerprint BLOB,
        PRIMARY KEY(root, rel)
    );
    ALTER TABLE job_items ADD COLUMN keep_duplicate INTEGER NOT NULL DEFAULT 0;
    """,
    # Индексы под горячие чтения: список очереди, история и спорные группы.
    # Без них SQLite перебирает таблицы целиком на каждый запрос интерфейса.
    """
    CREATE INDEX jobs_visible ON jobs(hidden, created_at DESC);
    CREATE INDEX job_items_state ON job_items(state, updated_at DESC);
    CREATE INDEX decisions_state ON decisions(state);
    """,
]


class Database:
    """Обёртка над sqlite3 с потокобезопасным доступом."""

    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA foreign_keys=ON")
        self._migrate()

    def _migrate(self) -> None:
        with self._lock:
            version = self._conn.execute("PRAGMA user_version").fetchone()[0]
            for index in range(version, len(MIGRATIONS)):
                self._conn.executescript(
                    "BEGIN;\n" + MIGRATIONS[index] + f"\nPRAGMA user_version = {index + 1};\nCOMMIT;"
                )

    def execute(self, sql: str, params: tuple[Any, ...] | dict[str, Any] = ()) -> sqlite3.Cursor:
        with self._lock:
            return self._conn.execute(sql, params)

    def query(self, sql: str, params: tuple[Any, ...] | dict[str, Any] = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(sql, params).fetchall()

    def query_one(
        self, sql: str, params: tuple[Any, ...] | dict[str, Any] = ()
    ) -> Optional[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(sql, params).fetchone()

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            self._conn.execute("BEGIN")
            try:
                yield self._conn
            except BaseException:
                self._conn.execute("ROLLBACK")
                raise
            self._conn.execute("COMMIT")

    def close(self) -> None:
        with self._lock:
            self._conn.close()
