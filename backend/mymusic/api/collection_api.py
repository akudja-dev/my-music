"""Медиатека: состояние индекса и сверка превью с тем, что уже есть."""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..collection.index import CollectionStatus, DuplicateDTO
from ..context import AppContext
from ..downloads.manager import planned_tags
from ..downloads.models import TagGuess
from .deps import get_ctx
from .errors import fail

router = APIRouter(tags=["collection"])


class CollectionCheckRequest(BaseModel):
    probe_id: str
    entry_ids: list[str] = Field(default_factory=list)
    mode: Literal["album", "tracks"] = "tracks"
    overrides: dict[str, TagGuess] = Field(default_factory=dict)
    album_override: Optional[TagGuess] = None


class CollectionCheck(BaseModel):
    status: CollectionStatus
    duplicates: list[DuplicateDTO]


@router.get("/collection", response_model=CollectionStatus)
def status(ctx: AppContext = Depends(get_ctx)) -> CollectionStatus:
    return ctx.collection.status()


@router.post("/collection/rescan", response_model=CollectionStatus)
def rescan(ctx: AppContext = Depends(get_ctx)) -> CollectionStatus:
    ctx.collection.rescan()
    return ctx.collection.status()


@router.post("/collection/check", response_model=CollectionCheck)
def check(request: CollectionCheckRequest, ctx: AppContext = Depends(get_ctx)) -> CollectionCheck:
    """Треки превью, которые уже лежат в медиатеке: по исполнителю, альбому и названию."""
    probe = ctx.prober.get(request.probe_id)
    if probe is None:
        raise fail(404, "probe_expired", "превью устарело, откройте ссылку заново", "retry")
    wanted = set(request.entry_ids) if request.entry_ids else None
    chosen = [entry for entry in probe.entries if entry.available and (wanted is None or entry.id in wanted)]
    _, tags = planned_tags(probe, chosen, request.mode, request.overrides, request.album_override)
    duplicates = ctx.collection.check(zip((entry.id for entry in chosen), tags))
    return CollectionCheck(status=ctx.collection.status(), duplicates=duplicates)
