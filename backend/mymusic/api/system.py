"""Состояние бэкенда и перезапуск."""

from __future__ import annotations

import os

from fastapi import APIRouter, BackgroundTasks, Depends

from .. import __version__
from ..context import EXIT_RESTART, AppContext
from ..ytdlp_runtime import runtime_info
from .deps import get_ctx
from .schemas import Health, OkResult, RuntimeInfo

router = APIRouter(tags=["system"])


@router.get("/health", response_model=Health)
def health(ctx: AppContext = Depends(get_ctx)) -> Health:
    channel = ctx.settings.get().tools.ytdlp_channel
    return Health(version=__version__, pid=os.getpid(), ytdlp=RuntimeInfo(**runtime_info(ctx.runtime, channel)))


@router.post("/system/restart", response_model=OkResult)
def restart(background: BackgroundTasks, ctx: AppContext = Depends(get_ctx)) -> OkResult:
    """Просит оболочку перезапустить бэкенд: нужно после обновления yt-dlp."""
    background.add_task(ctx.request_exit, EXIT_RESTART)
    return OkResult(ok=True)
