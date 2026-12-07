"""Deezer: запасной источник обложек альбомов и фото исполнителей.

Публичный API, ключ не требуется. Лимит около 50 запросов за 5 секунд.
Первый результат поиска бывает чужим, поэтому исполнитель и название сверяются.
"""

from __future__ import annotations

import logging
from typing import Any, Optional

from ..net import HttpClient, RateLimiter
from .match import best_match, search_query

log = logging.getLogger("musictidy.deezer")

BASE = "https://api.deezer.com"


class DeezerClient:
    def __init__(self, http: HttpClient) -> None:
        self.http = http
        self.limiter = RateLimiter(0.12)

    def _search(self, kind: str, query: str, limit: int = 10) -> list[dict[str, Any]]:
        if not query.strip():
            return []
        data = self.http.get_json(
            f"{BASE}/search/{kind}",
            params={"q": query, "limit": limit},
            limiter=self.limiter,
        )
        if not isinstance(data, dict):
            return []
        items = data.get("data")
        return items if isinstance(items, list) else []

    def album_cover(self, artist: str, album: str) -> Optional[str]:
        """URL обложки альбома, размер xl (1000x1000)."""
        found = best_match(
            (item for item in self._search("album", search_query(artist, album)) if _cover(item)),
            artist, album, _artist, lambda item: item.get("title"),
        )
        return _cover(found) if found else None

    def track_cover(self, artist: str, title: str) -> Optional[str]:
        """URL обложки альбома, на котором вышел трек.

        Нужно, когда релиз неизвестен: у одиночного трека альбома нет,
        и искать обложку по названию альбома нечем.
        """
        found = best_match(
            (item for item in self._search("track", search_query(artist, title)) if _cover(item.get("album") or {})),
            artist, title, _artist, lambda item: item.get("title"),
        )
        return _cover(found.get("album") or {}) if found else None

    def artist_image(self, artist: str) -> Optional[str]:
        """URL фото исполнителя, размер xl (1000x1000).

        Берём только точное совпадение имени: по нечёткому легко
        подцепить фото другого исполнителя.
        """
        wanted = artist.strip().lower()
        if not wanted:
            return None
        for item in self._search("artist", artist):
            if (item.get("name") or "").strip().lower() != wanted:
                continue
            url = item.get("picture_xl") or item.get("picture_big")
            if url:
                return url
        return None


def _artist(item: dict[str, Any]) -> Optional[str]:
    return (item.get("artist") or {}).get("name")


def _cover(item: dict[str, Any]) -> Optional[str]:
    """Самая крупная обложка из тех, что есть у альбома."""
    return item.get("cover_xl") or item.get("cover_big") or item.get("cover_medium")
