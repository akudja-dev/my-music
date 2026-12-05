"""Внешние программы и обновление yt-dlp."""

from __future__ import annotations

import logging
import threading
from datetime import datetime

import requests
from fastapi import APIRouter, Depends

from ..context import AppContext
from ..tools.service import TOOL_NAMES
from ..ytdlp_runtime import UpdateError, loaded_versions, runtime_info
from .deps import get_ctx
from .errors import fail
from .schemas import RuntimeInfo, StartedResult, ToolsDTO, ToolStatusDTO, UpdateCheck

log = logging.getLogger("mymusic.api.tools")
router = APIRouter(tags=["tools"])


@router.get("/tools", response_model=ToolsDTO)
def list_tools(ctx: AppContext = Depends(get_ctx)) -> ToolsDTO:
    tools = ctx.settings.get().tools
    info = RuntimeInfo(**runtime_info(ctx.runtime, tools.ytdlp_channel), last_check=tools.ytdlp_last_check)
    return ToolsDTO(
        tools=[ToolStatusDTO(**status.to_dict()) for status in ctx.tools.statuses()],
        installing=sorted(ctx.tools.installing()),
        ytdlp=info,
    )


@router.post("/tools/ytdlp/check", response_model=UpdateCheck)
def check_ytdlp(ctx: AppContext = Depends(get_ctx)) -> UpdateCheck:
    channel = ctx.settings.get().tools.ytdlp_channel
    try:
        info = ctx.runtime.check(channel, loaded_versions()["yt-dlp"])
    except (UpdateError, requests.RequestException, ValueError, KeyError) as exc:
        raise fail(502, "network", f"не удалось проверить обновления: {exc}", "retry") from exc
    ctx.settings.update({"tools": {"ytdlp_last_check": datetime.now().isoformat(timespec="seconds")}})
    return UpdateCheck(**info.to_dict())


@router.post("/tools/ytdlp/update", status_code=202, response_model=StartedResult)
def update_ytdlp(ctx: AppContext = Depends(get_ctx)) -> StartedResult:
    channel = ctx.settings.get().tools.ytdlp_channel
    if not ctx.runtime.begin_update():
        return StartedResult(started=False)

    def work() -> None:
        ctx.bus.publish("ytdlp_update", {"state": "started"})
        try:
            versions = ctx.runtime.install(channel)
        except Exception as exc:  # noqa: BLE001
            log.warning("обновление yt-dlp не удалось: %s", exc)
            ctx.bus.publish("ytdlp_update", {"state": "error", "message": str(exc)})
            return
        finally:
            ctx.runtime.end_update()
        ctx.bus.publish("ytdlp_update", {"state": "done", "versions": versions, "restart_required": True})

    threading.Thread(target=work, name="ytdlp-update", daemon=True).start()
    return StartedResult(started=True)


@router.post("/tools/{name}/install", status_code=202, response_model=StartedResult)
def install_tool(name: str, ctx: AppContext = Depends(get_ctx)) -> StartedResult:
    if name not in TOOL_NAMES:
        raise fail(404, "not_found", "неизвестный инструмент")
    return StartedResult(started=ctx.tools.install(name) is not None)
