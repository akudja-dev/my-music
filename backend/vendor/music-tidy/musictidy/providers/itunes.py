"""iTunes Search: второй запасной источник обложек.

Публичный API, ключ не требуется. Лимит около 20 запросов в минуту.
Поиск неточный: на «исполнитель альбом» первым легко приходит другой
альбом того же исполнителя, поэтому исполнитель и название сверяются.

Ищем всегда среди песен: поиск альбомов часть каталога не показывает
вовсе (Animals у Pink Floyd в нём нет), а у песни указаны и альбом,
и его обложка.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Optional

from ..net import HttpClient, RateLimiter
from .match import best_match, search_query

log = logging.getLogger("musictidy.itunes")

BASE = "https://itunes.apple.com/search"

# В адресе картинки размер стоит последним звеном: .../100x100bb.jpg.
_SIZE_RE = re.compile(r"/\d+x\d+bb\.(?:jpg|png)$")


class ITunesClient:
    def __init__(self, http: HttpClient) -> None:
        self.http = http
        self.limiter = RateLimiter(3.1)

    def _songs(self, term: str, limit: int = 25) -> list[dict[str, Any]]:
        if not term.strip():
            return []
        data = self.http.get_json(
            BASE,
            params={"term": term, "media": "music", "entity": "song", "limit": limit},
            limiter=self.limiter,
        )
        if not isinstance(data, dict):
            return []
        items = data.get("results")
        return items if isinstance(items, list) else []

    def album_cover(self, artist: str, album: str, size: int = 1200) -> Optional[str]:
        """URL обложки альбома нужного размера."""
        return self._cover("collectionName", artist, album, size)

    def track_cover(self, artist: str, title: str, size: int = 1200) -> Optional[str]:
        """URL обложки альбома, на котором вышел трек."""
        return self._cover("trackName", artist, title, size)

    def _cover(self, name_key: str, artist: str, name: str, size: int) -> Optional[str]:
        if not (name or "").strip():
            return None
        item = best_match(
            self._songs(search_query(artist, name)), artist, name, lambda song: song.get("artistName"), lambda song: song.get(name_key)
        )
        url = item.get("artworkUrl100") if item else None
        if not url:
            return None
        return _SIZE_RE.sub(f"/{size}x{size}bb.jpg", url)

