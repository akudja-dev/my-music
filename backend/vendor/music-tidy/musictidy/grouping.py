"""Сборка файлов в альбом-кандидаты."""

from __future__ import annotations

import re
import unicodedata
from collections import defaultdict
from pathlib import Path
from typing import Optional

from .config import Config
from .models import AlbumCandidate, Track
from .naming import guess_from_dir, parse_filename

# Папки вида CD1, Disc 2, Диск 3 считаются частью альбома уровнем выше.
_DISC_DIR_RE = re.compile(r"^(?:cd|disc|disk|диск)\s*[-_]?\s*(\d{1,2})$", re.IGNORECASE)


def normalize_key(text: Optional[str]) -> str:
    """Ключ группировки: без регистра, диакритики и лишних пробелов."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", text)
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    stripped = re.sub(r"[^\w\s]", " ", stripped, flags=re.UNICODE)
    return re.sub(r"\s+", " ", stripped).strip().casefold()


def disc_from_dir(directory: Path) -> Optional[int]:
    """Номер диска, если папка называется CD1, Disc 2 и подобное."""
    match = _DISC_DIR_RE.match(directory.name.strip())
    return int(match.group(1)) if match else None


def album_root(directory: Path) -> Path:
    """Папка альбома: если текущая это CD1, то поднимаемся на уровень выше."""
    return directory.parent if disc_from_dir(directory) else directory


def group_tracks(tracks: list[Track], config: Config) -> list[AlbumCandidate]:
    """Раскладывает треки по альбом-кандидатам.

    Приоритет ключа: теги albumartist и album. Если тега альбома нет,
    группируем по папке (с учётом подпапок CD1, CD2).
    """
    buckets: dict[str, list[Track]] = defaultdict(list)
    meta: dict[str, dict] = {}

    for track in tracks:
        tags = track.tags
        artist = tags.albumartist or tags.artist
        album = tags.album
        directory = album_root(track.path.parent)

        if album and album.strip():
            key = f"tag::{normalize_key(artist)}::{normalize_key(album)}"
            info = {
                "artist": (artist or "").strip() or None,
                "album": album.strip(),
                "dir": directory,
                "from_tags": True,
            }
        else:
            key = f"dir::{normalize_key(str(directory))}"
            guess = guess_from_dir(directory)
            info = {
                "artist": guess["artist"],
                "album": guess["album"],
                "dir": directory,
                "from_tags": False,
            }

        buckets[key].append(track)
        meta.setdefault(key, info)

    candidates: list[AlbumCandidate] = []
    for key, group in buckets.items():
        info = meta[key]
        group.sort(key=_track_sort_key)
        candidates.append(
            AlbumCandidate(
                key=key,
                tracks=group,
                source_dir=info["dir"],
                guessed_artist=info["artist"] or _artist_from_files(group),
                guessed_album=info["album"],
                from_tags=info["from_tags"],
            )
        )

    candidates = _merge_compilations(candidates)
    candidates = _split_mixed_dirs(candidates)
    candidates.sort(key=lambda c: str(c.source_dir).lower())
    return candidates


def _split_mixed_dirs(candidates: list[AlbumCandidate]) -> list[AlbumCandidate]:
    """Разбивает папку с разнородными файлами на отдельные треки.

    Папка загрузок вида "Исполнитель A - Песня.mp3", "Исполнитель B - Песня.mp3"
    без тегов это не альбом. Если бы такая группа искалась целиком,
    релиз не нашёлся бы ни для одного трека.
    """
    result: list[AlbumCandidate] = []
    for candidate in candidates:
        if candidate.from_tags or candidate.size < 2:
            result.append(candidate)
            continue

        artists = {
            normalize_key(parse_filename(t.path.name).get("artist"))
            for t in candidate.tracks
        }
        artists.discard("")
        if len(artists) < 2:
            result.append(candidate)
            continue

        for index, track in enumerate(candidate.tracks):
            parsed = parse_filename(track.path.name)
            result.append(
                AlbumCandidate(
                    key=f"{candidate.key}::single{index}",
                    tracks=[track],
                    source_dir=candidate.source_dir,
                    guessed_artist=parsed.get("artist"),
                    guessed_album=None,
                    from_tags=False,
                )
            )
    return result


def _merge_compilations(candidates: list[AlbumCandidate]) -> list[AlbumCandidate]:
    """Склеивает группы одного альбома, разошедшиеся по разным исполнителям.

    Сборник без тега albumartist иначе развалился бы на группу
    на каждого исполнителя, и каждый трек искался бы отдельно.
    Склеиваем только те, что лежат в одной папке и зовутся одинаково.
    """
    buckets: dict[tuple[str, str], list[AlbumCandidate]] = defaultdict(list)
    passthrough: list[AlbumCandidate] = []

    for candidate in candidates:
        has_albumartist = any(t.tags.albumartist for t in candidate.tracks)
        if candidate.from_tags and candidate.guessed_album and not has_albumartist:
            key = (normalize_key(candidate.guessed_album), normalize_key(str(candidate.source_dir)))
            buckets[key].append(candidate)
        else:
            passthrough.append(candidate)

    result = list(passthrough)
    for group in buckets.values():
        if len(group) == 1:
            result.append(group[0])
            continue
        tracks: list[Track] = []
        for candidate in group:
            tracks.extend(candidate.tracks)
        tracks.sort(key=_track_sort_key)
        first = group[0]
        result.append(
            AlbumCandidate(
                key=f"compilation::{first.key}",
                tracks=tracks,
                source_dir=first.source_dir,
                guessed_artist=None,
                guessed_album=first.guessed_album,
                from_tags=True,
            )
        )
    return result


def _track_sort_key(track: Track) -> tuple:
    disc = track.tags.discnumber or disc_from_dir(track.path.parent) or 1
    number = track.tags.tracknumber
    if number is None:
        parsed = parse_filename(track.path.name)
        number = parsed.get("track")
    return (disc, number if number is not None else 9999, track.path.name.lower())


def _artist_from_files(tracks: list[Track]) -> Optional[str]:
    """Исполнитель, выведенный из имён файлов, когда теги пустые."""
    names: dict[str, int] = defaultdict(int)
    for track in tracks:
        parsed = parse_filename(track.path.name)
        artist = parsed.get("artist")
        if artist:
            names[artist] += 1
    if not names:
        return None
    best, count = max(names.items(), key=lambda item: item[1])
    # Считаем осмысленным, только если так назван хотя бы каждый второй файл.
    return best if count * 2 >= len(tracks) else None


def is_compilation(candidate: AlbumCandidate) -> bool:
    """Разные исполнители у большинства треков означают сборник."""
    artists = {normalize_key(t.tags.artist) for t in candidate.tracks if t.tags.artist}
    artists.discard("")
    if len(artists) <= 1:
        return any(t.tags.compilation for t in candidate.tracks)
    return len(artists) >= max(2, len(candidate.tracks) // 2)
