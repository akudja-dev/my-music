"""YouTube Music через ytmusicapi: поиск и альбомы без авторизации.

Плоская выдача yt-dlp по YouTube Music содержит только названия, поэтому
для поиска и альбомов используется ytmusicapi: там есть исполнители,
альбом, длительность, номера треков и квадратные обложки.
"""

from __future__ import annotations

import re
import threading
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from .models import SearchItem
from .proxy import requests_proxies

_SIZE = re.compile(r"=w\d+-h\d+")


def large_thumbnail(thumbnails: Optional[list[dict[str, Any]]], size: int) -> Optional[str]:
    """URL самой большой миниатюры; у googleusercontent размер подменяется."""
    if not thumbnails:
        return None
    url = thumbnails[-1].get("url")
    if not url:
        return None
    return _SIZE.sub(f"=w{size}-h{size}", url) if _SIZE.search(url) else url


@dataclass
class AlbumTrack:
    video_id: Optional[str]
    title: str
    artists: list[str]
    number: Optional[int]
    duration: Optional[float]
    available: bool


@dataclass
class AlbumInfo:
    browse_id: str
    title: str
    artist: Optional[str]
    year: Optional[int]
    cover_url: Optional[str]
    playlist_id: Optional[str]
    tracks: list[AlbumTrack] = field(default_factory=list)


def _names(items: Optional[list[dict[str, Any]]]) -> list[str]:
    return [str(item["name"]) for item in items or [] if item.get("name")]


def _year(value: Any) -> Optional[int]:
    try:
        return int(str(value)[:4]) if value else None
    except ValueError:
        return None


class YTMusicSource:
    """Поиск и альбомы YouTube Music.

    factory получает прокси в виде requests (или None) и возвращает клиент;
    proxy отдаёт адрес прокси из настроек на момент запроса.
    """

    def __init__(
        self,
        factory: Optional[Callable[[Optional[dict[str, str]]], Any]] = None,
        proxy: Optional[Callable[[], Optional[str]]] = None,
    ) -> None:
        self._factory = factory
        self._proxy = proxy or (lambda: None)
        self._client: Any = None
        self._client_proxy: Optional[dict[str, str]] = None
        self._lock = threading.Lock()

    def _yt(self) -> Any:
        proxies = requests_proxies(self._proxy())
        with self._lock:
            # Клиент держит свою сессию: после смены прокси в настройках он создаётся заново.
            if self._client is None or proxies != self._client_proxy:
                self._client = self._make(proxies)
                self._client_proxy = proxies
            return self._client

    def _make(self, proxies: Optional[dict[str, str]]) -> Any:
        if self._factory is not None:
            return self._factory(proxies)
        from ytmusicapi import YTMusic

        return YTMusic(proxies=proxies)

    def search_songs(self, query: str, limit: int = 20) -> list[SearchItem]:
        items: list[SearchItem] = []
        for result in self._yt().search(query, filter="songs", limit=limit) or []:
            video_id = result.get("videoId")
            if not video_id:
                continue
            items.append(SearchItem(
                kind="song",
                url=f"https://www.youtube.com/watch?v={video_id}",
                title=result.get("title") or video_id,
                artist=", ".join(_names(result.get("artists"))) or None,
                album=(result.get("album") or {}).get("name"),
                year=_year(result.get("year")),
                duration=result.get("duration_seconds"),
                thumbnail=large_thumbnail(result.get("thumbnails"), 300),
                source="ytmusic_songs",
            ))
        return items

    def search_albums(self, query: str, limit: int = 20) -> list[SearchItem]:
        items: list[SearchItem] = []
        for result in self._yt().search(query, filter="albums", limit=limit) or []:
            browse_id = result.get("browseId")
            if not browse_id:
                continue
            items.append(SearchItem(
                kind="album",
                url=f"https://music.youtube.com/browse/{browse_id}",
                title=result.get("title") or browse_id,
                artist=", ".join(_names(result.get("artists"))) or None,
                year=_year(result.get("year")),
                thumbnail=large_thumbnail(result.get("thumbnails"), 300),
                source="ytmusic_albums",
            ))
        return items

    def album_browse_id(self, playlist_id: str) -> Optional[str]:
        try:
            return self._yt().get_album_browse_id(playlist_id) or None
        except Exception:  # noqa: BLE001
            return None

    def album(self, browse_id: str) -> Optional[AlbumInfo]:
        data = self._yt().get_album(browse_id)
        if not data:
            return None
        tracks = [
            AlbumTrack(
                video_id=track.get("videoId"),
                title=track.get("title") or "",
                artists=_names(track.get("artists")),
                number=track.get("trackNumber"),
                duration=track.get("duration_seconds"),
                available=bool(track.get("videoId")) and bool(track.get("isAvailable", True)),
            )
            for track in data.get("tracks") or []
        ]
        return AlbumInfo(
            browse_id=browse_id,
            title=data.get("title") or "",
            artist=", ".join(_names(data.get("artists"))) or None,
            year=_year(data.get("year")),
            cover_url=large_thumbnail(data.get("thumbnails"), 1200),
            playlist_id=data.get("audioPlaylistId"),
            tracks=tracks,
        )
