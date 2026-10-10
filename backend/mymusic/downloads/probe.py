"""Превью ссылки и поиск: yt-dlp для любых сайтов, ytmusicapi для YouTube Music."""

from __future__ import annotations

import logging
import re
import threading
import time
import uuid
from typing import Any, Callable, Optional
from urllib.parse import parse_qs, urlparse

from .errors import UserError, classify_error
from .metadata import guess_tags
from .models import Chapter, Entry, FormatInfo, ProbeResult, SearchItem, SearchResult, TagGuess
from .ytmusic import AlbumInfo, YTMusicSource

log = logging.getLogger("mymusic.probe")

_ALBUM_BROWSE = re.compile(r"music\.youtube\.com/browse/(MPREb_[\w-]+)")
_HIDDEN_TITLES = {"[private video]", "[deleted video]"}
SEARCH_LIMIT = 20
ACCESS_QUERY = "Beethoven Symphony No. 5"


class ProbeError(Exception):
    def __init__(self, error: UserError) -> None:
        super().__init__(error.message)
        self.error = error


class Prober:
    TTL = 1800.0

    def __init__(
        self,
        factory: Any,
        ytmusic: YTMusicSource,
        archive_has: Callable[[str, str], bool],
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.factory = factory
        self.ytmusic = ytmusic
        self.archive_has = archive_has
        self.clock = clock
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, ProbeResult]] = {}
        self._raw: dict[tuple[str, str], dict[str, Any]] = {}

    # --- Кэш ---------------------------------------------------------------

    def remember(self, result: ProbeResult) -> ProbeResult:
        with self._lock:
            self._expire()
            self._cache[result.probe_id] = (self.clock(), result)
        return result

    def get(self, probe_id: str) -> Optional[ProbeResult]:
        with self._lock:
            self._expire()
            found = self._cache.get(probe_id)
            return found[1] if found else None

    def raw(self, probe_id: str, entry_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            return self._raw.get((probe_id, entry_id))

    def remember_raw(self, probe_id: str, entry_id: str, info: dict[str, Any]) -> None:
        with self._lock:
            self._raw[(probe_id, entry_id)] = info

    def _expire(self) -> None:
        cutoff = self.clock() - self.TTL
        stale = [probe_id for probe_id, (stamp, _) in self._cache.items() if stamp < cutoff]
        for probe_id in stale:
            del self._cache[probe_id]
        for key in [key for key in self._raw if key[0] in stale]:
            del self._raw[key]

    # --- Превью ------------------------------------------------------------

    def probe(self, url: str) -> ProbeResult:
        url = (url or "").strip()
        if not re.match(r"^https?://", url, re.IGNORECASE):
            raise ProbeError(UserError("bad_url", "Это не похоже на ссылку"))
        album = self._ytmusic_album(url)
        if album is not None:
            return self.remember(self._from_album(url, album))
        return self.remember(self._from_ytdlp(url))

    def _ytmusic_album(self, url: str) -> Optional[AlbumInfo]:
        found = _ALBUM_BROWSE.search(url)
        browse_id = found.group(1) if found else None
        if browse_id is None:
            query = parse_qs(urlparse(url).query)
            playlist = (query.get("list") or [""])[0]
            if playlist.startswith("OLAK5uy_") and "v" not in query:
                browse_id = self.ytmusic.album_browse_id(playlist)
        if not browse_id:
            return None
        try:
            return self.ytmusic.album(browse_id)
        except Exception as exc:  # noqa: BLE001
            log.warning("альбом YouTube Music %s не получен: %s", browse_id, exc)
            return None

    def _from_album(self, url: str, album: AlbumInfo) -> ProbeResult:
        total = len(album.tracks)
        entries = []
        for position, track in enumerate(album.tracks, 1):
            number = track.number or position
            entries.append(Entry(
                id=track.video_id or f"missing-{position}",
                url=f"https://www.youtube.com/watch?v={track.video_id}" if track.video_id else url,
                extractor="Youtube",
                title=track.title or f"Трек {position}",
                duration=track.duration,
                thumbnail=album.cover_url,
                cover_url=album.cover_url,
                uploader=album.artist,
                index=number,
                tags=TagGuess(
                    title=track.title or None,
                    artist=", ".join(track.artists) or album.artist,
                    album=album.title or None,
                    albumartist=album.artist,
                    year=album.year,
                    tracknumber=number,
                    tracktotal=total,
                ),
                available=track.available,
            ))
        for entry in entries:
            entry.already_downloaded = self.archive_has("youtube", entry.id)
        return ProbeResult(
            probe_id=uuid.uuid4().hex,
            kind="playlist",
            source_url=url,
            extractor="YoutubeMusicAlbum",
            title=album.title or "Альбом",
            uploader=album.artist,
            thumbnail=album.cover_url,
            cover_url=album.cover_url,
            is_album=True,
            album=TagGuess(album=album.title or None, albumartist=album.artist, year=album.year),
            entries=entries,
            duration_total=sum(entry.duration or 0 for entry in entries) or None,
        )

    def _from_ytdlp(self, url: str) -> ProbeResult:
        query = parse_qs(urlparse(url).query)
        playlist_url = None
        if "v" in query and "list" in query:
            playlist_url = f"https://www.youtube.com/playlist?list={query['list'][0]}"
        try:
            with self.factory.create({"skip_download": True, "extract_flat": "in_playlist"}) as ydl:
                info = ydl.extract_info(url, download=False)
        except Exception as exc:  # noqa: BLE001
            raise ProbeError(classify_error(str(exc))) from exc
        if not info:
            raise ProbeError(UserError("unavailable", "По ссылке ничего не найдено"))

        extractor = info.get("extractor_key") or info.get("ie_key") or "Generic"
        probe_id = uuid.uuid4().hex
        if info.get("_type") in ("playlist", "multi_video") or "entries" in info:
            raw_entries = [entry for entry in (info.get("entries") or []) if entry]
            entries = [_entry(entry, extractor, index) for index, entry in enumerate(raw_entries, 1)]
            album = _playlist_album(info, extractor)
            result = ProbeResult(
                probe_id=probe_id,
                kind="playlist",
                source_url=url,
                extractor=extractor,
                title=info.get("title") or "Плейлист",
                uploader=info.get("uploader") or info.get("channel"),
                thumbnail=_thumbnail(info),
                is_album=album is not None,
                album=album,
                entries=entries,
                duration_total=sum(entry.duration or 0 for entry in entries) or None,
            )
        else:
            entry = _entry(info, extractor, None)
            result = ProbeResult(
                probe_id=probe_id,
                kind="single",
                source_url=url,
                extractor=extractor,
                title=entry.title,
                uploader=entry.uploader,
                thumbnail=entry.thumbnail,
                entries=[entry],
                formats=audio_formats(info),
                chapters=_chapters(info),
                duration_total=entry.duration,
                playlist_url=playlist_url,
            )
            self.remember_raw(probe_id, entry.id, info)
        for entry in result.entries:
            entry.already_downloaded = self.archive_has(entry.extractor.lower(), entry.id)
        return result

    # --- Поиск -------------------------------------------------------------

    def search(self, query: str, source: str) -> SearchResult:
        query = (query or "").strip()
        if not query:
            raise ProbeError(UserError("bad_query", "Пустой запрос"))
        try:
            if source == "ytmusic_songs":
                items = self.ytmusic.search_songs(query, SEARCH_LIMIT)
            elif source == "ytmusic_albums":
                items = self.ytmusic.search_albums(query, SEARCH_LIMIT)
            else:
                prefix = "ytsearch" if source == "youtube" else "scsearch"
                with self.factory.create({"skip_download": True, "extract_flat": "in_playlist"}) as ydl:
                    info = ydl.extract_info(f"{prefix}{SEARCH_LIMIT}:{query}", download=False)
                items = [_search_item(entry, source) for entry in (info or {}).get("entries") or [] if entry]
        except ProbeError:
            raise
        except Exception as exc:  # noqa: BLE001
            raise ProbeError(classify_error(str(exc))) from exc
        return SearchResult(query=query, source=source, items=items)

    def check_access(self) -> dict[str, Any]:
        """Пробует получить аудиопотоки трека YouTube Music с текущими настройками."""
        try:
            songs = self.ytmusic.search_songs(ACCESS_QUERY, 3)
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": classify_error(str(exc)).to_dict(), "url": None}
        if not songs:
            error = UserError("network", "YouTube Music не ответил", "retry")
            return {"ok": False, "error": error.to_dict(), "url": None}
        url = songs[0].url
        try:
            with self.factory.create({"skip_download": True}) as ydl:
                info = ydl.extract_info(url, download=False)
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": classify_error(str(exc)).to_dict(), "url": url}
        if audio_formats(info or {}):
            return {"ok": True, "error": None, "url": url, "title": (info or {}).get("title")}
        error = UserError("ytdlp_outdated", "Нет аудиопотоков: обновите yt-dlp", "update_ytdlp")
        return {"ok": False, "error": error.to_dict(), "url": url}


def audio_formats(info: dict[str, Any]) -> list[FormatInfo]:
    """Только аудиопотоки, лучшие первыми. Раскадровки и видео отбрасываются.

    yt-dlp уже отсортировал formats по своему предпочтению (лучший последним),
    поэтому порядок только переворачивается: первым идёт тот поток, который
    выберет bestaudio, а не тот, у которого битрейт на килобит выше.
    """
    formats = [
        FormatInfo(
            format_id=str(item.get("format_id")),
            ext=item.get("ext"),
            acodec=item.get("acodec"),
            abr=item.get("abr"),
            asr=item.get("asr"),
            filesize=item.get("filesize") or item.get("filesize_approx"),
            protocol=item.get("protocol"),
        )
        for item in info.get("formats") or []
        if item.get("vcodec") in ("none", None) and item.get("acodec") not in (None, "none")
    ]
    return list(reversed(formats))


def _chapters(info: dict[str, Any]) -> list[Chapter]:
    return [
        Chapter(title=chapter.get("title") or f"Часть {index}",
                start=float(chapter.get("start_time") or 0), end=float(chapter.get("end_time") or 0))
        for index, chapter in enumerate(info.get("chapters") or [], 1)
    ]


def _thumbnail(info: dict[str, Any]) -> Optional[str]:
    for item in reversed(info.get("thumbnails") or []):
        if item.get("url"):
            return item["url"]
    return info.get("thumbnail")


def _entry(info: dict[str, Any], default_extractor: str, index: Optional[int]) -> Entry:
    video_id = str(info.get("id") or uuid.uuid4().hex)
    title = info.get("title") or video_id
    duration = info.get("duration")
    return Entry(
        id=video_id,
        url=info.get("webpage_url") or info.get("url") or "",
        extractor=info.get("extractor_key") or info.get("ie_key") or default_extractor,
        title=title,
        duration=float(duration) if duration else None,
        thumbnail=_thumbnail(info),
        uploader=info.get("uploader") or info.get("channel"),
        index=index,
        tags=guess_tags(info),
        available=title.lower() not in _HIDDEN_TITLES and info.get("availability") != "private",
    )


def _playlist_album(info: dict[str, Any], extractor: str) -> Optional[TagGuess]:
    album = info.get("album")
    if album or "album" in extractor.lower():
        return TagGuess(
            album=album or info.get("title"),
            albumartist=info.get("artist") or info.get("uploader") or info.get("channel"),
            year=info.get("release_year"),
        )
    return None


def _search_item(info: dict[str, Any], source: str) -> SearchItem:
    duration = info.get("duration")
    return SearchItem(
        kind="video" if source == "youtube" else "song",
        url=info.get("url") or info.get("webpage_url") or "",
        title=info.get("title") or str(info.get("id") or ""),
        artist=info.get("uploader") or info.get("channel"),
        duration=float(duration) if duration else None,
        thumbnail=_thumbnail(info),
        source=source,
    )
