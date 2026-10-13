"""Локальные файлы библиотеки: аудио и встроенные обложки.

Отдаются только файлы внутри библиотеки (вместе с входящими) и кэша
превью, только аудио. Путь сначала приводится к абсолютному без ..,
затем сверяется с разрешёнными корнями.
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import FileResponse

from ..context import AppContext
from .deps import get_ctx

router = APIRouter(tags=["files"])

AUDIO_EXTS = {".mp3", ".m4a", ".mp4", ".opus", ".ogg", ".oga", ".flac", ".wav", ".aiff", ".aif", ".wma", ".webm"}
MIME = {".opus": "audio/ogg", ".oga": "audio/ogg", ".m4a": "audio/mp4", ".flac": "audio/flac",
        ".webm": "audio/webm", ".wma": "audio/x-ms-wma", ".aif": "audio/aiff", ".aiff": "audio/aiff"}


def allowed_roots(ctx: AppContext) -> list[Path]:
    roots = [ctx.paths.preview_cache]
    library = ctx.settings.get().library.root_path()
    if library is not None:
        roots.append(library)
    return roots


def _within(path: Path, root: Path) -> bool:
    child = os.path.normcase(os.path.abspath(str(path)))
    parent = os.path.normcase(os.path.abspath(str(root))).rstrip("\\/")
    return child == parent or child.startswith(parent + os.sep)


def checked_path(ctx: AppContext, raw: str, exts: set[str]) -> Path:
    path = Path(os.path.abspath(raw))
    if path.suffix.lower() not in exts:
        raise HTTPException(403, detail="тип файла не разрешён")
    if not any(_within(path, root) for root in allowed_roots(ctx)):
        raise HTTPException(403, detail="путь вне библиотеки")
    if not path.is_file():
        raise HTTPException(404, detail="файл не найден")
    return path


@router.get("/files/audio")
def file_audio(path: str, ctx: AppContext = Depends(get_ctx)) -> FileResponse:
    target = checked_path(ctx, path, AUDIO_EXTS)
    media = MIME.get(target.suffix.lower()) or mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    return FileResponse(target, media_type=media)


@router.get("/covers/release/{release_id}")
def release_cover(release_id: str, artist: str = "", album: str = "", ctx: AppContext = Depends(get_ctx)) -> Response:
    """Миниатюра обложки кандидата-релиза: кэш, Cover Art Archive, запасные Deezer и iTunes."""
    archive = ctx.settings.get().organize.cover_art_archive
    try:
        data = ctx.covers.get(release_id, artist, album, archive=archive) if ctx.covers else None
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    if data is None:
        raise HTTPException(404, detail="обложки нет")
    return Response(content=data, media_type="image/jpeg", headers={"Cache-Control": "max-age=86400"})


@router.get("/covers/file")
def file_cover(path: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    target = checked_path(ctx, path, AUDIO_EXTS)
    from musictidy.tags import TagError, open_adapter

    try:
        art = open_adapter(target).read_art()
    except (TagError, OSError, ValueError):
        art = None
    if not art:
        raise HTTPException(404, detail="обложки нет")
    media = "image/png" if art[:8] == b"\x89PNG\r\n\x1a\n" else "image/jpeg"
    return Response(content=art, media_type=media, headers={"Cache-Control": "max-age=60"})
