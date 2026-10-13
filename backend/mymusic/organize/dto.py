"""Модели организации для API и событий, преобразование из music-tidy."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from musictidy.decisions import Problem
from musictidy.engine import GroupResult, describe
from musictidy.models import AlbumCandidate, AlbumPlan, ReleaseMatch, Track

from ..downloads.models import TagGuess
from ..models import AudioFormat

CAA_THUMB = "https://coverartarchive.org/release/{id}/front-250"
MB_RELEASE = "https://musicbrainz.org/release/{id}"


class FileDTO(BaseModel):
    path: str
    name: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    tracknumber: Optional[int] = None
    duration: float = 0.0
    has_art: bool = False


class TrackRefDTO(BaseModel):
    position: int
    disc: int
    title: str
    length: Optional[float] = None
    artist: Optional[str] = None


class MappingDTO(BaseModel):
    file_index: int
    track_index: int
    duration_diff: Optional[float] = None


class CandidateDTO(BaseModel):
    release_id: str
    title: str
    artist: str
    date: Optional[str] = None
    year: Optional[int] = None
    original_year: Optional[int] = None
    country: Optional[str] = None
    status: Optional[str] = None
    albumtype: Optional[str] = None
    label: Optional[str] = None
    catalognumber: Optional[str] = None
    track_count: int = 0
    disc_count: int = 1
    score: float = 0.0
    breakdown: dict[str, float] = Field(default_factory=dict)
    cover_url: Optional[str] = None
    musicbrainz_url: Optional[str] = None
    tracks: list[TrackRefDTO] = Field(default_factory=list)
    mapping: list[MappingDTO] = Field(default_factory=list)


class ChangeDTO(BaseModel):
    field: str
    old: Any = None
    new: Any = None


class TrackPlanDTO(BaseModel):
    source: str
    target: str
    target_relative: str
    moves: bool
    changes: list[ChangeDTO] = Field(default_factory=list)
    new_art: bool = False


class PlanDTO(BaseModel):
    cover_url: Optional[str] = None
    cover_source: Optional[str] = None
    target_dir: Optional[str] = None
    tracks: list[TrackPlanDTO] = Field(default_factory=list)
    files_moved: int = 0
    tags_changed: int = 0


class GroupDTO(BaseModel):
    group_id: str
    status: str
    reason: Optional[str] = None
    title: str
    source_dir: str
    files: list[FileDTO] = Field(default_factory=list)
    alternatives: list[CandidateDTO] = Field(default_factory=list)
    match: Optional[CandidateDTO] = None
    plan: Optional[PlanDTO] = None
    applicable: bool = False
    applied: bool = False
    job_id: Optional[str] = None


class InboxFileDTO(BaseModel):
    path: str
    relative: str
    name: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    duration: float = 0.0
    size: int = 0
    has_art: bool = False
    modified: str
    job_id: Optional[str] = None
    source_url: Optional[str] = None
    note: Optional[str] = None
    pending_decision: Optional[str] = None


class DecisionSummary(BaseModel):
    group_id: str
    job_id: Optional[str] = None
    title: str
    files: list[str]
    created_at: str
    thumbnail: Optional[str] = None


class ResolveResultDTO(BaseModel):
    group: GroupDTO
    journal: Optional[str] = None


class JournalDTO(BaseModel):
    name: str
    created_at: str
    source: str
    title: Optional[str] = None
    job_id: Optional[str] = None
    root: Optional[str] = None
    counts: dict[str, Any] = Field(default_factory=dict)
    undone_at: Optional[str] = None


class JournalEntryDTO(BaseModel):
    op: str
    src: Optional[str] = None
    dst: Optional[str] = None
    path: Optional[str] = None


class JournalDetailDTO(BaseModel):
    journal: JournalDTO
    entries: list[JournalEntryDTO]
    truncated: bool = False


class ProblemDTO(BaseModel):
    code: str
    message: str
    fatal: bool = False


class RunDTO(BaseModel):
    id: str
    root: str
    mode: str
    state: str
    error: Optional[str] = None
    created_at: str
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    problems: list[ProblemDTO] = Field(default_factory=list)
    summary: dict[str, int] = Field(default_factory=dict)
    groups: list[GroupDTO] = Field(default_factory=list)
    unreadable: list[str] = Field(default_factory=list)
    journals: list[str] = Field(default_factory=list)


class ApplyDTO(BaseModel):
    journal: Optional[str] = None
    applied: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)
    files_moved: int = 0
    files_tagged: int = 0
    covers_embedded: int = 0
    cancelled: bool = False


class PredictedTrackDTO(BaseModel):
    entry_id: str
    target_relative: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    albumartist: Optional[str] = None
    year: Optional[int] = None
    tracknumber: Optional[int] = None


class PredictionDTO(BaseModel):
    status: str
    match: Optional[CandidateDTO] = None
    alternatives: list[CandidateDTO] = Field(default_factory=list)
    cover_url: Optional[str] = None
    tracks: list[PredictedTrackDTO] = Field(default_factory=list)


Mode = Literal["normal", "fingerprint_only", "rename_only"]


class ChoiceRequest(BaseModel):
    kind: Literal["release", "musicbrainz", "skip", "accept"]
    value: Optional[str] = None


class PathsRequest(BaseModel):
    paths: list[str] = Field(min_length=1)


class ReidentifyRequest(PathsRequest):
    mode: Mode = "normal"


class AssignRequest(PathsRequest):
    release: str = Field(min_length=1)


class RunRequest(BaseModel):
    root: str
    mode: Mode = "normal"
    covers: bool = True
    lastfm: Optional[bool] = None
    fingerprint: Optional[bool] = None


class RunResolveRequest(ChoiceRequest):
    group_id: str


class RunApplyRequest(BaseModel):
    group_ids: list[str] = Field(min_length=1)


class UndoRequest(BaseModel):
    dry_run: bool = False


class PredictRequest(BaseModel):
    probe_id: str
    entry_ids: list[str] = Field(default_factory=list)
    mode: Literal["album", "tracks"] = "tracks"
    format: AudioFormat = "original"
    overrides: dict[str, TagGuess] = Field(default_factory=dict)
    album_override: Optional[TagGuess] = None


def relative(path: Path, root: Path) -> str:
    try:
        return str(Path(path).relative_to(root))
    except ValueError:
        return str(path)


def _json_safe(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


def file_dto(track: Track) -> FileDTO:
    tags = track.tags
    return FileDTO(
        path=str(track.path), name=track.path.name, title=tags.title, artist=tags.artist or tags.albumartist,
        album=tags.album, tracknumber=tags.tracknumber, duration=round(track.duration or 0.0, 1),
        has_art=track.has_art,
    )


def candidate_dto(match: ReleaseMatch, candidate: Optional[AlbumCandidate] = None) -> CandidateDTO:
    tracks = [
        TrackRefDTO(position=item.position, disc=item.disc, title=item.title,
                    length=item.length_ms / 1000 if item.length_ms else None, artist=item.artist)
        for item in match.tracks
    ]
    mapping: list[MappingDTO] = []
    if candidate is not None:
        for file_index, track_index in sorted(match.mapping.items()):
            local = candidate.tracks[file_index] if file_index < len(candidate.tracks) else None
            remote = match.tracks[track_index] if track_index < len(match.tracks) else None
            diff = None
            if local and remote and remote.length_ms and local.duration:
                diff = round(local.duration - remote.length_ms / 1000, 1)
            mapping.append(MappingDTO(file_index=file_index, track_index=track_index, duration_diff=diff))
    has_release = bool(match.release_id)
    return CandidateDTO(
        release_id=match.release_id, title=match.title, artist=match.artist, date=match.date,
        year=match.year, original_year=match.original_year, country=match.country, status=match.status,
        albumtype=match.albumtype, label=match.label, catalognumber=match.catalognumber,
        track_count=match.track_count or len(match.tracks), disc_count=match.disc_count,
        score=round(match.score, 4), breakdown={key: round(value, 4) for key, value in match.breakdown.items()},
        cover_url=CAA_THUMB.format(id=match.release_id) if has_release else None,
        musicbrainz_url=MB_RELEASE.format(id=match.release_id) if has_release else None,
        tracks=tracks, mapping=mapping,
    )


def plan_dto(plan: AlbumPlan, root: Path) -> PlanDTO:
    tracks = []
    for track_plan in plan.track_plans:
        changes = [ChangeDTO(field=name, old=_json_safe(old), new=_json_safe(new))
                   for name, (old, new) in sorted(track_plan.changes.items())]
        tracks.append(TrackPlanDTO(
            source=str(track_plan.track.path), target=str(track_plan.target_path),
            target_relative=relative(track_plan.target_path, root), moves=track_plan.moves,
            changes=changes, new_art=track_plan.needs_art,
        ))
    target_dir = relative(plan.track_plans[0].target_path.parent, root) if plan.track_plans else None
    return PlanDTO(
        cover_url=plan.cover_url, cover_source=plan.cover_source, target_dir=target_dir, tracks=tracks,
        files_moved=sum(1 for item in tracks if item.moves),
        tags_changed=sum(1 for item in tracks if item.changes),
    )


def group_dto(group: GroupResult, root: Path, job_id: Optional[str] = None, applied: bool = False) -> GroupDTO:
    candidate = group.candidate
    return GroupDTO(
        group_id=group.group_id, status=group.status, reason=group.reason, title=describe(candidate),
        source_dir=str(candidate.source_dir), files=[file_dto(track) for track in candidate.tracks],
        alternatives=[candidate_dto(match, candidate) for match in group.alternatives],
        match=candidate_dto(group.match, candidate) if group.match else None,
        plan=plan_dto(group.plan, root) if group.plan else None,
        applicable=group.applicable, applied=applied, job_id=job_id,
    )


_KEYS = "Ключ задаётся в настройках, раздел «Ключи»."
ARCHIVE_NOTICE = (
    "archive.org не отвечает: обложки взяты из Deezer и iTunes. "
    "Чтобы не ждать его, выключите Cover Art Archive в настройках организации."
)


def warning_dto(event: Any) -> ProblemDTO:
    """Предупреждение прогона словами приложения: без файла настроек music-tidy.

    Недоступный archive.org не сбой: обложки нашлись в запасных источниках.
    По коду caa_unavailable интерфейс показывает его спокойно.
    """
    code = getattr(event, "code", "") or "warning"
    message = ARCHIVE_NOTICE if code == "caa_unavailable" else event.message
    return ProblemDTO(code=code, message=message)


def problem_dto(problem: Problem) -> ProblemDTO:
    """Проблема music-tidy словами приложения: без переменных окружения и флагов командной строки."""
    message = problem.message
    if problem.code == "no_lastfm_key":
        message = f"Нет ключа Last.fm: жанры не подтянутся. {_KEYS}"
    elif problem.code == "fingerprint_unavailable":
        if "ACOUSTID_API_KEY" in message:
            message = f"Отпечатки недоступны: нет ключа AcoustID. {_KEYS}"
        elif "fpcalc" in message:
            message = "Отпечатки недоступны: не найден fpcalc. Установить его можно в настройках, раздел «Инструменты»."
    return ProblemDTO(code=problem.code, message=message, fatal=problem.fatal)
