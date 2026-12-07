"""Cover Art Archive: обложки по MBID релиза или релиз-группы."""

from __future__ import annotations

import logging
from typing import Any, Optional

from ..net import HttpClient, RateLimiter

log = logging.getLogger("musictidy.caa")

BASE = "https://coverartarchive.org"

# Сам Cover Art Archive картинок не хранит: любой запрос он перенаправляет на
# archive.org. Недоступен archive.org, значит, недоступны и обложки отсюда.
ARCHIVE_HOST = "archive.org"
ARCHIVE_UNAVAILABLE = (
    "archive.org не отвечает: обложки взяты из Deezer и iTunes. "
    "Чтобы не ждать его, задайте cover_art_archive = false в разделе [covers]."
)

# Порядок предпочтения размеров: сначала крупные.
_SIZE_KEYS = ("1200", "large", "500", "small", "250")


class CoverArtArchiveClient:
    def __init__(self, http: HttpClient) -> None:
        self.http = http
        self.limiter = RateLimiter(0.4)

    def _images(self, kind: str, mbid: str) -> list[dict[str, Any]]:
        data = self.http.get_json(f"{BASE}/{kind}/{mbid}", limiter=self.limiter)
        if not isinstance(data, dict):
            return []
        images = data.get("images")
        return images if isinstance(images, list) else []

    @staticmethod
    def _best_url(images: list[dict[str, Any]]) -> Optional[str]:
        front = [img for img in images if img.get("front")] or images
        for image in front:
            thumbs = image.get("thumbnails") or {}
            for key in _SIZE_KEYS:
                url = thumbs.get(key)
                if url:
                    return url
            if image.get("image"):
                return image["image"]
        return None

    def release_cover(self, release_id: str) -> Optional[str]:
        """URL обложки конкретного релиза."""
        if not release_id:
            return None
        return self._best_url(self._images("release", release_id))

    def release_group_cover(self, group_id: str) -> Optional[str]:
        """URL обложки релиз-группы, когда у конкретного издания её нет."""
        if not group_id:
            return None
        return self._best_url(self._images("release-group", group_id))
