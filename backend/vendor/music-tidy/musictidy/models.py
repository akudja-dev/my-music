"""Модели данных пайплайна."""

from __future__ import annotations

import dataclasses
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

_YEAR_RE = re.compile(r"(\d{4})")


@dataclass
class TagSet:
    """Единый набор тегов, независимый от формата файла."""

    title: Optional[str] = None
    artist: Optional[str] = None
    albumartist: Optional[str] = None
    album: Optional[str] = None
    date: Optional[str] = None
    originaldate: Optional[str] = None
    tracknumber: Optional[int] = None
    tracktotal: Optional[int] = None
    discnumber: Optional[int] = None
    disctotal: Optional[int] = None
    genre: Optional[str] = None
    composer: Optional[str] = None
    isrc: Optional[str] = None
    comment: Optional[str] = None
    compilation: Optional[bool] = None
    albumtype: Optional[str] = None
    country: Optional[str] = None
    label: Optional[str] = None
    catalognumber: Optional[str] = None
    mb_recordingid: Optional[str] = None
    mb_releaseid: Optional[str] = None
    mb_releasegroupid: Optional[str] = None
    mb_artistid: Optional[str] = None
    mb_albumartistid: Optional[str] = None

    @property
    def year(self) -> Optional[int]:
        for value in (self.date, self.originaldate):
            if value:
                found = _YEAR_RE.search(str(value))
                if found:
                    return int(found.group(1))
        return None

    def merged_with(self, other: "TagSet") -> "TagSet":
        """Новый набор: значения other перекрывают текущие, если они заполнены."""
        merged = dataclasses.replace(self)
        for f in dataclasses.fields(TagSet):
            new_value = getattr(other, f.name)
            if new_value not in (None, "", []):
                setattr(merged, f.name, new_value)
        return merged

    def diff(self, other: "TagSet") -> dict[str, tuple[Any, Any]]:
        """Поля, которые изменятся при переходе к other."""
        changes: dict[str, tuple[Any, Any]] = {}
        for f in dataclasses.fields(TagSet):
            old = getattr(self, f.name)
            new = getattr(other, f.name)
            if old != new:
                changes[f.name] = (old, new)
        return changes

    def to_dict(self) -> dict[str, Any]:
        return dataclasses.asdict(self)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "TagSet":
        known = {f.name for f in dataclasses.fields(cls)}
        return cls(**{k: v for k, v in data.items() if k in known})

    def is_empty(self) -> bool:
        return all(getattr(self, f.name) in (None, "") for f in dataclasses.fields(TagSet))


@dataclass
class Track:
    """Один аудиофайл на диске."""

    path: Path
    duration: float = 0.0
    bitrate: int = 0
    filesize: int = 0
    tags: TagSet = field(default_factory=TagSet)
    art_len: int = 0
    art_dims: Optional[tuple[int, int]] = None
    fingerprint: Optional[str] = None
    error: Optional[str] = None

    @property
    def ext(self) -> str:
        return self.path.suffix.lower()

    @property
    def has_art(self) -> bool:
        return self.art_len > 0


@dataclass
class AlbumCandidate:
    """Группа файлов, которая предположительно является одним альбомом."""

    key: str
    tracks: list[Track]
    source_dir: Path
    guessed_artist: Optional[str] = None
    guessed_album: Optional[str] = None
    from_tags: bool = True

    @property
    def size(self) -> int:
        return len(self.tracks)


@dataclass
class MBTrack:
    """Трек в релизе MusicBrainz."""

    position: int
    disc: int
    title: str
    length_ms: Optional[int]
    recording_id: Optional[str]
    artist: Optional[str]
    artist_id: Optional[str]
    isrc: Optional[str] = None


@dataclass
class ReleaseMatch:
    """Кандидат-релиз с оценкой соответствия локальной группе."""

    release_id: str
    releasegroup_id: Optional[str]
    title: str
    artist: str
    artist_id: Optional[str]
    date: Optional[str]
    country: Optional[str]
    status: Optional[str]
    # Дата первого выпуска релиз-группы: год оригинала, а не переиздания.
    originaldate: Optional[str] = None
    label: Optional[str] = None
    catalognumber: Optional[str] = None
    albumtype: Optional[str] = None
    track_count: int = 0
    disc_count: int = 1
    tracks: list[MBTrack] = field(default_factory=list)
    score: float = 0.0
    breakdown: dict[str, float] = field(default_factory=dict)
    source: str = "musicbrainz"
    # Индекс локального трека -> индекс в self.tracks
    mapping: dict[int, int] = field(default_factory=dict)

    @property
    def year(self) -> Optional[int]:
        if self.date:
            found = _YEAR_RE.search(self.date)
            if found:
                return int(found.group(1))
        return None

    @property
    def original_year(self) -> Optional[int]:
        """Год оригинального выпуска, если он известен."""
        if self.originaldate:
            found = _YEAR_RE.search(self.originaldate)
            if found:
                return int(found.group(1))
        return self.year

    def describe(self) -> str:
        if not self.release_id:
            # Псевдорелиз из одного трека: издание неизвестно.
            title = self.tracks[0].title if self.tracks else ""
            return f"{self.artist} - {title} [запись без альбома]"
        bits = [f"{self.artist} - {self.title}"]
        year = str(self.year or "")
        if self.original_year and self.original_year != self.year:
            year = f"{year}, ориг. {self.original_year}"
        meta = [b for b in (year, self.country, self.status, self.albumtype) if b]
        if meta:
            bits.append("[" + ", ".join(meta) + "]")
        bits.append(f"{self.track_count} треков")
        return " ".join(bits)


@dataclass
class TrackPlan:
    """Что сделать с одним файлом."""

    track: Track
    target_path: Path
    new_tags: TagSet
    changes: dict[str, tuple[Any, Any]] = field(default_factory=dict)
    needs_art: bool = False

    @property
    def moves(self) -> bool:
        return str(self.track.path) != str(self.target_path)


@dataclass
class AlbumPlan:
    """План по одной группе файлов."""

    candidate: AlbumCandidate
    match: Optional[ReleaseMatch] = None
    status: str = "pending"  # auto | ask | chosen | unsorted | error | skipped
    reason: Optional[str] = None
    track_plans: list[TrackPlan] = field(default_factory=list)
    alternatives: list[ReleaseMatch] = field(default_factory=list)
    cover_url: Optional[str] = None
    cover_source: Optional[str] = None
    cover_target: Optional[Path] = None
    artist_image_url: Optional[str] = None
    artist_image_target: Optional[Path] = None
    # Фото исполнителя внутрь файлов: готовый artist.jpg или ссылка на скачивание.
    artist_art_file: Optional[Path] = None
    artist_art_url: Optional[str] = None

    @property
    def score(self) -> float:
        return self.match.score if self.match else 0.0


@dataclass
class RunStats:
    """Сводка прогона."""

    scanned: int = 0
    unreadable: int = 0
    groups: int = 0
    auto_matched: int = 0
    manually_matched: int = 0
    unsorted: int = 0
    errors: int = 0
    files_moved: int = 0
    files_tagged: int = 0
    covers_embedded: int = 0
    covers_written: int = 0
    artist_images: int = 0
    network_failures: int = 0
    fingerprints: int = 0

    def to_dict(self) -> dict[str, int]:
        return dataclasses.asdict(self)
