"""Модели загрузки: превью, поиск, задания, история."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, computed_field

from ..models import DownloadOptions


class TagGuess(BaseModel):
    """Теги, которые будут записаны в файл."""

    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    albumartist: Optional[str] = None
    year: Optional[int] = None
    tracknumber: Optional[int] = None
    tracktotal: Optional[int] = None
    discnumber: Optional[int] = None

    def merged(self, other: Optional["TagGuess"]) -> "TagGuess":
        """Новый набор: заполненные поля other поверх текущих."""
        if other is None:
            return self.model_copy()
        data = self.model_dump()
        for key, value in other.model_dump().items():
            if value not in (None, ""):
                data[key] = value
        return TagGuess(**data)


class FormatInfo(BaseModel):
    format_id: str
    ext: Optional[str] = None
    acodec: Optional[str] = None
    abr: Optional[float] = None
    asr: Optional[int] = None
    filesize: Optional[int] = None
    protocol: Optional[str] = None


class Chapter(BaseModel):
    title: str
    start: float
    end: float


class Entry(BaseModel):
    id: str
    url: str
    extractor: str
    title: str
    duration: Optional[float] = None
    thumbnail: Optional[str] = None
    cover_url: Optional[str] = None
    uploader: Optional[str] = None
    index: Optional[int] = None
    tags: TagGuess = Field(default_factory=TagGuess)
    already_downloaded: bool = False
    available: bool = True


class ProbeResult(BaseModel):
    probe_id: str
    kind: Literal["single", "playlist"]
    source_url: str
    extractor: str
    title: str
    uploader: Optional[str] = None
    thumbnail: Optional[str] = None
    cover_url: Optional[str] = None
    is_album: bool = False
    album: Optional[TagGuess] = None
    entries: list[Entry] = Field(default_factory=list)
    formats: list[FormatInfo] = Field(default_factory=list)
    chapters: list[Chapter] = Field(default_factory=list)
    duration_total: Optional[float] = None
    playlist_url: Optional[str] = None


SearchSource = Literal["ytmusic_songs", "ytmusic_albums", "youtube", "soundcloud"]


class SearchItem(BaseModel):
    kind: Literal["song", "album", "video", "playlist"]
    url: str
    title: str
    artist: Optional[str] = None
    album: Optional[str] = None
    year: Optional[int] = None
    duration: Optional[float] = None
    thumbnail: Optional[str] = None
    source: SearchSource


class SearchResult(BaseModel):
    query: str
    source: SearchSource
    items: list[SearchItem]


class CreateJobRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    probe_id: str
    entry_ids: list[str] = Field(min_length=1)
    mode: Literal["album", "tracks"] = "tracks"
    options: DownloadOptions = Field(default_factory=DownloadOptions)
    overrides: dict[str, TagGuess] = Field(default_factory=dict)
    album_override: Optional[TagGuess] = None
    # Треки, которые уже есть в медиатеке, но пользователь всё равно их качает.
    keep_duplicates: list[str] = Field(default_factory=list)


ItemState = Literal["queued", "downloading", "processing", "done", "failed", "canceled", "paused"]
JobState = Literal["queued", "running", "paused", "done", "partial", "failed", "canceled"]
OrganizeState = Literal["pending", "running", "done", "needs_decision", "in_inbox", "failed"]


class ErrorInfo(BaseModel):
    code: str
    message: str
    action: Optional[str] = None


class JobItem(BaseModel):
    id: str
    job_id: str
    idx: int
    url: str
    extractor: Optional[str] = None
    video_id: Optional[str] = None
    title: Optional[str] = None
    tags: TagGuess = Field(default_factory=TagGuess)
    cover_url: Optional[str] = None
    duration: Optional[float] = None
    state: ItemState
    stage: Optional[str] = None
    progress: float = 0.0
    downloaded_bytes: Optional[int] = None
    total_bytes: Optional[int] = None
    speed: Optional[float] = None
    eta: Optional[float] = None
    file_path: Optional[str] = None
    final_path: Optional[str] = None
    organize_note: Optional[str] = None
    error: Optional[ErrorInfo] = None
    updated_at: str
    keep_duplicate: bool = False


class Job(BaseModel):
    id: str
    created_at: str
    updated_at: str
    source_url: str
    title: str
    subtitle: Optional[str] = None
    thumbnail: Optional[str] = None
    kind: Literal["single", "playlist"]
    mode: Literal["album", "tracks"]
    options: DownloadOptions
    album: Optional[TagGuess] = None
    folder: str
    state: JobState
    organize_state: Optional[OrganizeState] = None
    organize_summary: Optional[dict[str, Any]] = None
    journal: Optional[str] = None
    hidden: bool = False
    items: list[JobItem] = Field(default_factory=list)

    @computed_field
    @property
    def progress(self) -> float:
        if not self.items:
            return 0.0
        return round(sum(item.progress for item in self.items) / len(self.items), 4)

    @computed_field
    @property
    def counts(self) -> dict[str, int]:
        result = {"total": len(self.items), "done": 0, "failed": 0, "active": 0, "queued": 0}
        for item in self.items:
            if item.state == "done":
                result["done"] += 1
            elif item.state == "failed":
                result["failed"] += 1
            elif item.state in ("downloading", "processing"):
                result["active"] += 1
            elif item.state == "queued":
                result["queued"] += 1
        return result


class HistoryItem(BaseModel):
    item_id: str
    job_id: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    source_url: str
    path: Optional[str] = None
    downloaded_at: str
    exists: bool = False
