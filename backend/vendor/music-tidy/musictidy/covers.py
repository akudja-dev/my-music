"""Подбор и загрузка обложек альбомов и фото исполнителей."""

from __future__ import annotations

import logging
from typing import Optional

from .config import Config
from .imaging import image_size, normalize_jpeg
from .models import ReleaseMatch, RunStats, Track
from .net import HttpClient
from .providers.coverart import CoverArtArchiveClient
from .providers.deezer import DeezerClient
from .providers.itunes import ITunesClient

log = logging.getLogger("musictidy.covers")


class CoverService:
    """Ищет обложку и приводит её к единому виду."""

    def __init__(
        self,
        http: HttpClient,
        caa: CoverArtArchiveClient,
        deezer: DeezerClient,
        config: Config,
        stats: Optional[RunStats] = None,
        itunes: Optional[ITunesClient] = None,
    ) -> None:
        self.http = http
        self.caa = caa
        self.deezer = deezer
        self.itunes = itunes
        self.config = config
        self.stats = stats or RunStats()
        self._downloads: dict[str, Optional[bytes]] = {}

    # --- Поиск URL --------------------------------------------------------

    def album_cover_url(self, match: ReleaseMatch) -> tuple[Optional[str], Optional[str]]:
        """URL обложки альбома и название источника.

        Порядок: Cover Art Archive (точное издание), затем Deezer и iTunes
        по исполнителю и названию.
        """
        if self.config.covers.cover_art_archive:
            url = self.caa.release_cover(match.release_id)
            if url:
                return url, "coverartarchive/release"

            if match.releasegroup_id:
                url = self.caa.release_group_cover(match.releasegroup_id)
                if url:
                    return url, "coverartarchive/release-group"

        url = self.deezer.album_cover(match.artist, match.title)
        if url:
            return url, "deezer"
        if self.itunes:
            url = self.itunes.album_cover(match.artist, match.title, self.config.covers.max_size)
            if url:
                return url, "itunes"
        return None, None

    def single_cover_url(
        self, artist: Optional[str], title: Optional[str]
    ) -> tuple[Optional[str], Optional[str]]:
        """Обложка для трека без известного релиза."""
        if not title:
            return None, None
        url = self.deezer.track_cover(artist or "", title)
        if url:
            return url, "deezer/track"
        if self.itunes:
            url = self.itunes.track_cover(artist or "", title, self.config.covers.max_size)
            if url:
                return url, "itunes/track"
        return None, None

    def artist_image_url(self, artist: str) -> Optional[str]:
        if not artist:
            return None
        return self.deezer.artist_image(artist)

    # --- Загрузка ---------------------------------------------------------

    def fetch(self, url: Optional[str]) -> Optional[bytes]:
        """Скачивает изображение и приводит его к JPEG нужного размера."""
        if not url:
            return None
        if url in self._downloads:
            return self._downloads[url]

        raw = self.http.get_bytes(url)
        result: Optional[bytes] = None
        if raw:
            result = normalize_jpeg(
                raw,
                max_size=self.config.covers.max_size,
                quality=self.config.covers.jpeg_quality,
            )
            if result is None:
                log.debug("изображение по %s не декодируется", url)
        else:
            self.stats.network_failures += 1
        self._downloads[url] = result
        return result

    # --- Решение о замене -------------------------------------------------

    def needs_new_art(self, track: Track) -> bool:
        """Стоит ли заменять встроенную обложку трека."""
        if not self.config.covers.embed:
            return False
        if self.config.covers.replace_existing:
            return True
        if not track.has_art:
            return True
        dims = track.art_dims
        if not dims:
            # Обложка есть, но не декодируется: считаем испорченной.
            return True
        return min(dims) < self.config.covers.min_size

    def file_needs_cover(self, path) -> bool:
        """Нужно ли класть cover.jpg рядом с треками."""
        if not self.config.covers.save_file:
            return False
        if not path.exists():
            return True
        try:
            dims = image_size(path.read_bytes())
        except OSError:
            return True
        return not dims or min(dims) < self.config.covers.min_size
