"""Миниатюры обложек релизов для кандидатов: кэш на диске, Cover Art Archive, запасные Deezer и iTunes.

Cover Art Archive отдаёт картинки с archive.org, который доступен не из каждой
сети (например, через VPN). Тогда миниатюра берётся у Deezer, а затем у iTunes
по исполнителю и альбому, как это делает и music-tidy при организации.
"""

from __future__ import annotations

import re
import threading
import time
from pathlib import Path
from typing import Any, Iterator, Optional

from musictidy.imaging import normalize_jpeg
from musictidy.net import HttpClient
from musictidy.providers.coverart import CoverArtArchiveClient
from musictidy.providers.deezer import DeezerClient
from musictidy.providers.itunes import ITunesClient

MBID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
SIZE = 250
# Промах помнится час: обложку не ищут заново при каждом показе кандидата.
MISS_TTL = 3600.0


class ReleaseCovers:
    def __init__(self, folder: Path, user_agent: str, http: Optional[Any] = None) -> None:
        self.folder = folder
        self.http = http or HttpClient(user_agent, timeout=8, retries=0, dead_host_ttl=600)
        self.caa = CoverArtArchiveClient(self.http)
        self.deezer = DeezerClient(self.http)
        self.itunes = ITunesClient(self.http)
        self._missing: dict[str, float] = {}
        self._lock = threading.Lock()

    def get(self, release_id: str, artist: str = "", album: str = "", archive: bool = True) -> Optional[bytes]:
        """JPEG до 250 px или None, если обложки не нашлось. archive=False пропускает Cover Art Archive."""
        if not MBID.fullmatch(release_id):
            raise LookupError("нет такого релиза")
        path = self.folder / f"{release_id}.jpg"
        if path.is_file():
            return path.read_bytes()
        with self._lock:
            missed = self._missing.get(release_id)
        if missed is not None and time.monotonic() - missed < MISS_TTL:
            return None
        for url in self._sources(release_id, artist, album, archive):
            raw = self.http.get_bytes(url)
            data = normalize_jpeg(raw, max_size=SIZE, quality=85) if raw else None
            if data:
                self._store(path, data)
                return data
        with self._lock:
            self._missing[release_id] = time.monotonic()
        return None

    def _sources(self, release_id: str, artist: str, album: str, archive: bool) -> Iterator[str]:
        """Адреса по порядку: следующий источник спрашивается, только если предыдущий не помог."""
        if archive:
            url = self.caa.release_cover(release_id)
            if url:
                yield url
        url = self.deezer.album_cover(artist, album)
        if url:
            yield url
        url = self.itunes.album_cover(artist, album, size=SIZE)
        if url:
            yield url

    def _store(self, path: Path, data: bytes) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        temp = path.with_name(f"{path.stem}.{threading.get_ident()}.tmp")
        temp.write_bytes(data)
        temp.replace(path)
