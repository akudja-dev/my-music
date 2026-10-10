"""Модели ответов API, которые раньше отдавались словарями.

Из схемы OpenAPI генерируются TS-типы интерфейса, поэтому у каждого маршрута
должна быть точная модель ответа.
"""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel

from ..downloads.models import ErrorInfo


class RuntimeInfo(BaseModel):
    version: Optional[str] = None
    ejs_version: Optional[str] = None
    channel: str
    installed: Optional[str] = None
    pending_restart: bool = False
    last_check: Optional[str] = None


class Health(BaseModel):
    version: str
    pid: int
    ytdlp: RuntimeInfo


class OkResult(BaseModel):
    ok: bool


class StartedResult(BaseModel):
    started: bool


class QueuedResult(BaseModel):
    queued: bool


class RemovedResult(BaseModel):
    removed: int


class TrashedResult(BaseModel):
    trashed: int


class Suggestions(BaseModel):
    library_root: str
    env_file: Optional[str] = None
    contact_email: Optional[str] = None


class EnvCandidate(BaseModel):
    path: Optional[str] = None


class ImportEnvResult(BaseModel):
    imported: list[str]
    status: dict[str, bool]


KeyState = Literal["ok", "invalid", "missing", "error"]


class VerifyResult(BaseModel):
    lastfm: KeyState
    acoustid: KeyState


class ToolStatusDTO(BaseModel):
    name: str
    found: bool
    path: Optional[str] = None
    version: Optional[str] = None
    source: Optional[str] = None
    detail: Optional[str] = None
    installable: bool = True


class ToolsDTO(BaseModel):
    tools: list[ToolStatusDTO]
    installing: list[str]
    ytdlp: RuntimeInfo


class UpdateCheck(BaseModel):
    current: Optional[str] = None
    latest: Optional[str] = None
    available: bool
    channel: str


class YoutubeCheck(BaseModel):
    ok: bool
    error: Optional[ErrorInfo] = None
    url: Optional[str] = None
    title: Optional[str] = None


class AcceptResult(BaseModel):
    journal: Optional[str] = None
    moved: int
    errors: list[str]


class UndoResult(BaseModel):
    moves: int = 0
    tags: int = 0
    covers: int = 0
    dirs: int = 0
    errors: int = 0
