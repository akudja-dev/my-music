"""SQLite-кэш HTTP-ответов, чтобы повторные прогоны не били по API."""

from __future__ import annotations

import hashlib
import sqlite3
import threading
import time
from pathlib import Path
from typing import Optional

_SCHEMA = """
CREATE TABLE IF NOT EXISTS responses (
    key    TEXT PRIMARY KEY,
    ts     INTEGER NOT NULL,
    status INTEGER NOT NULL,
    body   BLOB
);
CREATE INDEX IF NOT EXISTS responses_ts ON responses(ts);
"""


class ResponseCache:
    """Ключ: URL с параметрами. Значение: тело ответа и его код."""

    def __init__(self, path: Path, ttl_days: int = 30) -> None:
        self.path = path
        self.ttl = max(1, ttl_days) * 86400
        self._lock = threading.Lock()
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(str(self.path), check_same_thread=False)
        self._conn.executescript(_SCHEMA)
        self._conn.commit()

    @staticmethod
    def make_key(url: str, params: Optional[dict] = None) -> str:
        payload = url
        if params:
            items = sorted((str(k), str(v)) for k, v in params.items() if v is not None)
            payload += "?" + "&".join(f"{k}={v}" for k, v in items)
        return hashlib.sha1(payload.encode("utf-8")).hexdigest()

    def get(self, key: str) -> Optional[tuple[int, bytes]]:
        cutoff = int(time.time()) - self.ttl
        with self._lock:
            row = self._conn.execute(
                "SELECT status, body, ts FROM responses WHERE key = ?", (key,)
            ).fetchone()
        if not row:
            return None
        status, body, ts = row
        if ts < cutoff:
            self.delete(key)
            return None
        return int(status), bytes(body or b"")

    def put(self, key: str, status: int, body: bytes) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO responses(key, ts, status, body) VALUES (?,?,?,?)",
                (key, int(time.time()), int(status), sqlite3.Binary(body or b"")),
            )
            self._conn.commit()

    def delete(self, key: str) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM responses WHERE key = ?", (key,))
            self._conn.commit()

    def purge_expired(self) -> int:
        cutoff = int(time.time()) - self.ttl
        with self._lock:
            cursor = self._conn.execute("DELETE FROM responses WHERE ts < ?", (cutoff,))
            self._conn.commit()
            return cursor.rowcount

    def close(self) -> None:
        with self._lock:
            self._conn.close()
