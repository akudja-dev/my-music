"""Клиент Last.fm: жанры и запасной текстовый поиск.

Для чтения достаточно API key. Secret нужен только авторизованным
методам (скробблинг), поэтому здесь не используется.

Изображения Last.fm не отдаёт с 2019 года (в ответе placeholder-звезда),
поэтому обложки берутся из Cover Art Archive и Deezer.
"""

from __future__ import annotations

import logging
from typing import Any, Optional

from ..net import HttpClient, RateLimiter

log = logging.getLogger("musictidy.lastfm")

BASE = "https://ws.audioscrobbler.com/2.0/"

# Теги, которые не являются жанрами.
_TAG_STOPLIST = {
    "seen live", "favorites", "favourites", "awesome", "favorite songs",
    "my favorites", "love", "loved", "beautiful", "albums i own", "vinyl",
    "spotify", "check out", "best", "amazing", "cool", "good", "great",
    "under 2000 listeners", "male vocalists", "female vocalists", "00s",
    "10s", "90s", "80s", "70s", "60s", "50s", "russian", "usa", "uk",
    "american", "british", "german", "swedish", "japanese",
}

_MIN_TAG_COUNT = 15


class LastFmClient:
    """Обёртка над публичным REST Last.fm."""

    def __init__(self, http: HttpClient, api_key: str) -> None:
        self.http = http
        self.api_key = api_key
        self.limiter = RateLimiter(0.25)

    @property
    def enabled(self) -> bool:
        return bool(self.api_key)

    def _call(self, method: str, **params: Any) -> Optional[dict[str, Any]]:
        if not self.enabled:
            return None
        query = {"method": method, "api_key": self.api_key, "format": "json"}
        query.update({k: v for k, v in params.items() if v})
        data = self.http.get_json(BASE, params=query, limiter=self.limiter)
        if isinstance(data, dict) and data.get("error"):
            log.debug("Last.fm %s вернул ошибку %s: %s", method, data.get("error"), data.get("message"))
            return None
        return data if isinstance(data, dict) else None

    # --- Жанры -----------------------------------------------------------

    @staticmethod
    def _pick_genre(tags: Any) -> Optional[str]:
        items: list[dict[str, Any]] = []
        if isinstance(tags, dict):
            raw = tags.get("tag")
            if isinstance(raw, dict):
                items = [raw]
            elif isinstance(raw, list):
                items = [t for t in raw if isinstance(t, dict)]
        elif isinstance(tags, list):
            items = [t for t in tags if isinstance(t, dict)]

        for item in items:
            name = (item.get("name") or "").strip()
            if not name or name.lower() in _TAG_STOPLIST:
                continue
            try:
                count = int(item.get("count") or 0)
            except (TypeError, ValueError):
                count = 0
            if count and count < _MIN_TAG_COUNT:
                continue
            return name.title() if name.islower() else name
        return None

    def album_genre(self, artist: str, album: str, mbid: Optional[str] = None) -> Optional[str]:
        data = self._call("album.getinfo", artist=artist, album=album, mbid=mbid, autocorrect=1)
        if not data:
            return None
        return self._pick_genre((data.get("album") or {}).get("tags"))

    def artist_genre(self, artist: str, mbid: Optional[str] = None) -> Optional[str]:
        data = self._call("artist.getinfo", artist=artist, mbid=mbid, autocorrect=1)
        if not data:
            return None
        return self._pick_genre((data.get("artist") or {}).get("tags"))

    def track_genre(self, artist: str, track: str, mbid: Optional[str] = None) -> Optional[str]:
        data = self._call("track.getinfo", artist=artist, track=track, mbid=mbid, autocorrect=1)
        if not data:
            return None
        return self._pick_genre((data.get("track") or {}).get("toptags"))

    # --- Запасной поиск --------------------------------------------------

    def search_track(self, query: str, limit: int = 5) -> list[dict[str, str]]:
        """Поиск трека по свободной строке. Возвращает пары исполнитель-название."""
        data = self._call("track.search", track=query, limit=limit)
        if not data:
            return []
        matches = ((data.get("results") or {}).get("trackmatches") or {}).get("track")
        if isinstance(matches, dict):
            matches = [matches]
        results = []
        for item in matches or []:
            if not isinstance(item, dict):
                continue
            results.append(
                {
                    "artist": (item.get("artist") or "").strip(),
                    "title": (item.get("name") or "").strip(),
                    "mbid": (item.get("mbid") or "").strip(),
                }
            )
        return [r for r in results if r["artist"] and r["title"]]

    def track_album(self, artist: str, track: str) -> Optional[dict[str, str]]:
        """Альбом, в котором Last.fm числит трек."""
        data = self._call("track.getinfo", artist=artist, track=track, autocorrect=1)
        if not data:
            return None
        album = (data.get("track") or {}).get("album") or {}
        title = (album.get("title") or "").strip()
        if not title:
            return None
        return {
            "album": title,
            "artist": (album.get("artist") or artist).strip(),
            "mbid": (album.get("mbid") or "").strip(),
        }
