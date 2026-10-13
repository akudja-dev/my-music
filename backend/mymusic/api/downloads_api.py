"""Превью, поиск, прослушивание, задания и история загрузок."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from ..context import AppContext
from ..downloads.errors import classify_error
from ..downloads.models import CreateJobRequest, HistoryItem, Job, ProbeResult, SearchResult, SearchSource
from ..downloads.probe import ProbeError
from ..downloads.proxy import requests_proxies
from .deps import get_ctx
from .schemas import RemovedResult, YoutubeCheck

router = APIRouter(tags=["downloads"])

JOB_ACTIONS = ("cancel", "pause", "resume", "retry")


class ProbeRequest(BaseModel):
    url: str


class SearchRequest(BaseModel):
    query: str = Field(min_length=1)
    source: SearchSource = "ytmusic_songs"


@router.post("/probe", response_model=ProbeResult)
def probe(request: ProbeRequest, ctx: AppContext = Depends(get_ctx)) -> ProbeResult:
    try:
        return ctx.prober.probe(request.url)
    except ProbeError as exc:
        raise HTTPException(422, detail=exc.error.to_dict()) from exc


@router.get("/probe/{probe_id}", response_model=ProbeResult)
def get_probe(probe_id: str, ctx: AppContext = Depends(get_ctx)) -> ProbeResult:
    result = ctx.prober.get(probe_id)
    if result is None:
        raise HTTPException(404, detail="превью устарело")
    return result


@router.post("/search", response_model=SearchResult)
def search(request: SearchRequest, ctx: AppContext = Depends(get_ctx)) -> SearchResult:
    try:
        return ctx.prober.search(request.query, request.source)
    except ProbeError as exc:
        raise HTTPException(422, detail=exc.error.to_dict()) from exc


@router.post("/youtube/check", response_model=YoutubeCheck)
def youtube_check(ctx: AppContext = Depends(get_ctx)) -> YoutubeCheck:
    return YoutubeCheck(**ctx.prober.check_access())


@router.get("/preview/{probe_id}/{entry_id}/audio")
def preview_audio(probe_id: str, entry_id: str, request: Request, ctx: AppContext = Depends(get_ctx)):
    try:
        stream = ctx.preview.stream_info(probe_id, entry_id)
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, detail=classify_error(str(exc)).to_dict()) from exc

    if stream.protocol.startswith("http"):
        headers = dict(stream.headers)
        if request.headers.get("range"):
            headers["Range"] = request.headers["range"]
        upstream = ctx.preview.session.get(
            stream.url, headers=headers, stream=True, timeout=(10, 30),
            proxies=requests_proxies(ctx.settings.get().download.proxy),
        )
        if upstream.status_code not in (200, 206):
            upstream.close()
            raise HTTPException(502, detail={"code": "preview_failed",
                                             "message": f"источник ответил {upstream.status_code}",
                                             "action": "update_ytdlp"})
        passthrough = {name: upstream.headers[name] for name in ("Content-Length", "Content-Range")
                       if name in upstream.headers}
        passthrough["Accept-Ranges"] = "bytes"

        def body():
            try:
                yield from upstream.iter_content(65536)
            finally:
                upstream.close()

        return StreamingResponse(body(), status_code=upstream.status_code, media_type=stream.mime,
                                 headers=passthrough)
    try:
        path = ctx.preview.snippet(stream, f"{probe_id}:{entry_id}")
    except LookupError as exc:
        raise HTTPException(502, detail={"code": "preview_failed", "message": str(exc), "action": None}) from exc
    return FileResponse(path, media_type="audio/webm")


@router.get("/jobs", response_model=list[Job])
def list_jobs(active: bool = False, ctx: AppContext = Depends(get_ctx)) -> list[Job]:
    return ctx.downloads.jobs(active_only=active)


@router.post("/jobs", response_model=Job, status_code=201)
def create_job(request: CreateJobRequest, ctx: AppContext = Depends(get_ctx)) -> Job:
    try:
        return ctx.downloads.create_job(request)
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.post("/jobs/clear-finished", response_model=RemovedResult)
def clear_finished(ctx: AppContext = Depends(get_ctx)) -> RemovedResult:
    return RemovedResult(removed=ctx.downloads.clear_finished())


@router.get("/jobs/{job_id}", response_model=Job)
def get_job(job_id: str, ctx: AppContext = Depends(get_ctx)) -> Job:
    job = ctx.downloads.job(job_id)
    if job is None:
        raise HTTPException(404, detail="задание не найдено")
    return job


@router.post("/jobs/{job_id}/{action}", response_model=Job)
def job_action(job_id: str, action: str, ctx: AppContext = Depends(get_ctx)) -> Job:
    if action not in JOB_ACTIONS:
        raise HTTPException(404, detail="неизвестное действие")
    try:
        return getattr(ctx.downloads, f"{action}_job")(job_id)
    except KeyError as exc:
        raise HTTPException(404, detail="задание не найдено") from exc


@router.delete("/jobs/{job_id}", status_code=204)
def delete_job(job_id: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    try:
        ctx.downloads.remove_job(job_id)
    except KeyError as exc:
        raise HTTPException(404, detail="задание не найдено") from exc
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    return Response(status_code=204)


@router.get("/history", response_model=list[HistoryItem])
def history(q: str = "", limit: int = 100, offset: int = 0, ctx: AppContext = Depends(get_ctx)) -> list[HistoryItem]:
    return ctx.jobs.history(query=q, limit=max(1, min(limit, 500)), offset=max(0, offset))
