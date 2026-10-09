"""Доступность SponsorBlock.

Если сервис не отвечает, yt-dlp трижды ждёт по 30 секунд и валит
предобработку. Поэтому доступность проверяется заранее коротким запросом,
результат запоминается, и при недоступности трек качается без вырезания
немузыкальных вставок, а не падает.
"""

from __future__ import annotations

import threading
import time
from typing import Any, Callable, Optional

import requests

URL = "https://sponsor.ajay.app/api/skipSegments"
# Любой ответ, даже 404 «сегментов нет», значит, что сервис доступен.
PROBE_PARAMS = {"videoID": "dQw4w9WgXcQ", "categories": '["music_offtopic"]'}


class SponsorBlockGate:
    def __init__(
        self,
        get: Optional[Callable[..., Any]] = None,
        ttl: float = 600.0,
        timeout: float = 4.0,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._get = get or requests.get
        self.ttl = ttl
        self.timeout = timeout
        self.clock = clock
        self._lock = threading.Lock()
        self._ok: Optional[bool] = None
        self._checked_at = 0.0

    def available(self) -> bool:
        with self._lock:
            if self._ok is not None and self.clock() - self._checked_at < self.ttl:
                return self._ok
        ok = self._probe()
        with self._lock:
            self._ok = ok
            self._checked_at = self.clock()
        return ok

    def mark_down(self) -> None:
        with self._lock:
            self._ok = False
            self._checked_at = self.clock()

    def _probe(self) -> bool:
        try:
            self._get(URL, params=PROBE_PARAMS, timeout=self.timeout, headers={"User-Agent": "MyMusic"})
        except requests.RequestException:
            return False
        return True
