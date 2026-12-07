"""Клиент MusicBrainz (read-only, без авторизации).

Публичный API требует осмысленный User-Agent и не более одного запроса
в секунду. Авторизация нужна только для записи в базу, поэтому OAuth
здесь не используется.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Optional

from ..models import MBTrack, ReleaseMatch
from ..net import HttpClient, RateLimiter

log = logging.getLogger("musictidy.mb")

BASE = "https://musicbrainz.org/ws/2"
VARIOUS_ARTISTS_ID = "89ad4ac3-39f7-470e-963a-56509c546377"

RELEASE_INC = "recordings+artist-credits+labels+release-groups+isrcs+media"
RECORDING_INC = "artist-credits+releases+release-groups+media"

_LUCENE_SPECIAL = re.compile(r'([+\-!(){}\[\]^"~*?:\\/]|&&|\|\|)')


def escape_lucene(text: str) -> str:
    """Экранирует спецсимволы поискового языка MusicBrainz."""
    return _LUCENE_SPECIAL.sub(r"\\\1", text or "").strip()


def credit_name(credits: Optional[list[dict[str, Any]]]) -> Optional[str]:
    """Склеивает artist-credit в читаемую строку с учётом joinphrase."""
    if not credits:
        return None
    parts: list[str] = []
    for item in credits:
        if isinstance(item, str):
            parts.append(item)
            continue
        name = item.get("name") or (item.get("artist") or {}).get("name") or ""
        parts.append(name + (item.get("joinphrase") or ""))
    return "".join(parts).strip() or None


def credit_id(credits: Optional[list[dict[str, Any]]]) -> Optional[str]:
    if not credits:
        return None
    first = credits[0]
    if isinstance(first, dict):
        return (first.get("artist") or {}).get("id")
    return None


def album_type(release: dict[str, Any]) -> Optional[str]:
    group = release.get("release-group") or {}
    primary = group.get("primary-type")
    secondary = group.get("secondary-types") or []
    if primary and secondary:
        return f"{primary}/{'/'.join(secondary)}"
    return primary or (secondary[0] if secondary else None)


class MusicBrainzClient:
    """Поиск релизов и записей."""

    def __init__(self, http: HttpClient) -> None:
        self.http = http
        # Публичный лимит: 1 запрос в секунду. Берём запас.
        self.limiter = RateLimiter(1.1)

    # --- Поиск релизов ---------------------------------------------------

    def search_releases(
        self,
        artist: Optional[str],
        album: Optional[str],
        track_count: Optional[int] = None,
        limit: int = 10,
    ) -> list[dict[str, Any]]:
        """Поиск релизов по исполнителю и названию альбома."""
        clauses: list[str] = []
        if album:
            clauses.append(f'release:"{escape_lucene(album)}"')
        if artist and not is_various_name(artist):
            clauses.append(f'artist:"{escape_lucene(artist)}"')
        if not clauses:
            return []
        query = " AND ".join(clauses)
        if track_count:
            query += f" AND tracks:[{max(1, track_count - 2)} TO {track_count + 2}]"

        data = self.http.get_json(
            f"{BASE}/release",
            params={"query": query, "fmt": "json", "limit": limit},
            limiter=self.limiter,
        )
        if not data:
            return []
        return data.get("releases") or []

    def get_release(self, release_id: str) -> Optional[dict[str, Any]]:
        """Полные данные релиза вместе со списком треков."""
        return self.http.get_json(
            f"{BASE}/release/{release_id}",
            params={"inc": RELEASE_INC, "fmt": "json"},
            limiter=self.limiter,
        )

    # --- Поиск записей ---------------------------------------------------

    def search_recordings(
        self,
        artist: Optional[str],
        title: Optional[str],
        duration: Optional[float] = None,
        limit: int = 15,
        tolerance_ms: int = 8000,
    ) -> list[dict[str, Any]]:
        """Поиск записей. Длительность резко сужает выдачу.

        У популярной песни в базе сотни записей (концерты, ремиксы,
        каверы) с одинаковым текстовым скором, и без фильтра по
        длительности студийный оригинал в первую десятку не попадает.
        """
        clauses: list[str] = []
        if title:
            clauses.append(f'recording:"{escape_lucene(title)}"')
        if artist:
            clauses.append(f'artist:"{escape_lucene(artist)}"')
        if not clauses:
            return []

        base_query = " AND ".join(clauses)
        queries = []
        if duration:
            ms = int(duration * 1000)
            low = max(0, ms - tolerance_ms)
            queries.append(f"{base_query} AND dur:[{low} TO {ms + tolerance_ms}]")
        queries.append(base_query)

        for query in queries:
            data = self.http.get_json(
                f"{BASE}/recording",
                params={"query": query, "fmt": "json", "limit": limit},
                limiter=self.limiter,
            )
            recordings = (data or {}).get("recordings") or []
            if recordings:
                return recordings
        return []

    def releases_by_recording(self, recording_id: str, limit: int = 100) -> list[dict[str, Any]]:
        """Все издания, содержащие запись.

        Отдельная выборка нужна потому, что inc=releases у самой записи
        обрезается двумя десятками изданий, и оригинальный альбом
        популярной песни в этот срез не попадает.
        """
        if not recording_id:
            return []
        data = self.http.get_json(
            f"{BASE}/release",
            params={
                "recording": recording_id,
                "inc": "release-groups+artist-credits+media",
                "fmt": "json",
                "limit": limit,
            },
            limiter=self.limiter,
        )
        if not isinstance(data, dict):
            return []
        return data.get("releases") or []

    def get_recording(self, recording_id: str) -> Optional[dict[str, Any]]:
        return self.http.get_json(
            f"{BASE}/recording/{recording_id}",
            params={"inc": RECORDING_INC, "fmt": "json"},
            limiter=self.limiter,
        )

    # --- Разбор ----------------------------------------------------------

    @staticmethod
    def parse_release(raw: dict[str, Any]) -> ReleaseMatch:
        """Превращает JSON релиза в ReleaseMatch."""
        credits = raw.get("artist-credit")
        label = None
        catalog = None
        for info in raw.get("label-info") or []:
            label = label or (info.get("label") or {}).get("name")
            catalog = catalog or info.get("catalog-number")

        tracks: list[MBTrack] = []
        media = raw.get("media") or []
        for medium in media:
            disc = int(medium.get("position") or 1)
            for track in medium.get("tracks") or []:
                recording = track.get("recording") or {}
                isrcs = recording.get("isrcs") or []
                tracks.append(
                    MBTrack(
                        position=int(track.get("position") or track.get("number") or 0),
                        disc=disc,
                        title=track.get("title") or recording.get("title") or "",
                        length_ms=track.get("length") or recording.get("length"),
                        recording_id=recording.get("id"),
                        artist=credit_name(track.get("artist-credit") or recording.get("artist-credit"))
                        or credit_name(credits),
                        artist_id=credit_id(track.get("artist-credit") or recording.get("artist-credit"))
                        or credit_id(credits),
                        isrc=isrcs[0] if isrcs else None,
                    )
                )

        declared = raw.get("track-count")
        if not declared:
            declared = sum(int(m.get("track-count") or 0) for m in media) or len(tracks)

        return ReleaseMatch(
            release_id=raw.get("id", ""),
            releasegroup_id=(raw.get("release-group") or {}).get("id"),
            title=raw.get("title") or "",
            artist=credit_name(credits) or "",
            artist_id=credit_id(credits),
            date=raw.get("date") or (raw.get("release-group") or {}).get("first-release-date"),
            originaldate=(raw.get("release-group") or {}).get("first-release-date"),
            country=raw.get("country"),
            status=raw.get("status"),
            label=label,
            catalognumber=catalog,
            albumtype=album_type(raw),
            track_count=int(declared or 0),
            disc_count=len(media) or 1,
            tracks=tracks,
        )


def is_various_name(name: Optional[str]) -> bool:
    return bool(name) and name.strip().lower() in {
        "various artists", "various", "va", "сборник", "разные исполнители",
    }


def is_various_release(match: ReleaseMatch) -> bool:
    return match.artist_id == VARIOUS_ARTISTS_ID or is_various_name(match.artist)
