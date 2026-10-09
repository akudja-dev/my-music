"""Внешние программы и обновление yt-dlp."""

from __future__ import annotations

import logging
import threading
from datetime import datetime

import requests
from fastapi import APIRouter, Depends, HTTPException

from ..context import AppContext
from ..tools.service import TOOL_NAMES
from ..ytdlp_runtime import UpdateError, loaded_versions, runtime_info
from .deps import get_ctx

log = logging.getLogger("mymusic.api.tools")
router = APIRouter(tags=["tools"])


@router.get("/tools")
def list_tools(ctx: AppContext = Depends(get_ctx)) -> dict:
    tools = ctx.settings.get().tools
    info = runtime_info(ctx.runtime, tools.ytdlp_channel)
    info["last_check"] = tools.ytdlp_last_check
    return {
        "tools": [status.to_dict() for status in ctx.tools.statuses()],
        "installing": sorted(ctx.tools.installing()),
        "ytdlp": info,
    }


@router.post("/tools/ytdlp/check")
def check_ytdlp(ctx: AppContext = Depends(get_ctx)) -> dict:
    channel = ctx.settings.get().tools.ytdlp_channel
    try:
        info = ctx.runtime.check(channel, loaded_versions()["yt-dlp"])
    except (UpdateError, requests.RequestException, ValueError, KeyError) as exc:
        raise HTTPException(502, detail=f"не удалось проверить обновления: {exc}") from exc
    ctx.settings.update({"tools": {"ytdlp_last_check": datetime.now().isoformat(timespec="seconds")}})
    return info.to_dict()


@router.post("/tools/ytdlp/update", status_code=202)
def update_ytdlp(ctx: AppContext = Depends(get_ctx)) -> dict:
    channel = ctx.settings.get().tools.ytdlp_channel

    def work() -> None:
        ctx.bus.publish("ytdlp_update", {"state": "started"})
        try:
            versions = ctx.runtime.install(channel)
        except Exception as exc:  # noqa: BLE001
            log.warning("обновление yt-dlp не удалось: %s", exc)
            ctx.bus.publish("ytdlp_update", {"state": "error", "message": str(exc)})
            return
        ctx.bus.publish("ytdlp_update", {"state": "done", "versions": versions, "restart_required": True})

    threading.Thread(target=work, name="ytdlp-update", daemon=True).start()
    return {"started": True}


@router.post("/tools/{name}/install", status_code=202)
def install_tool(name: str, ctx: AppContext = Depends(get_ctx)) -> dict:
    if name not in TOOL_NAMES:
        raise HTTPException(404, detail="неизвестный инструмент")
    return {"started": ctx.tools.install(name) is not None}
