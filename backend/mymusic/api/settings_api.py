"""Настройки, ключи API, пресеты, подсказки первого запуска."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Optional

from fastapi import APIRouter, Body, Depends, HTTPException, Response
from pydantic import BaseModel, ValidationError

from ..context import AppContext
from ..keycheck import verify_acoustid, verify_lastfm
from ..keystore import discover_env_file, import_env, secrets_status, validate_name
from ..logs import MASKER
from ..models import DownloadOptions
from ..presets import Preset
from ..settings import Settings, check_library, discover_contact_email, ensure_inbox, suggest_library_root
from ..templates import TemplatePreview, TemplateSet, preview
from .deps import get_ctx
from .schemas import EnvCandidate, ImportEnvResult, Suggestions, VerifyResult

router = APIRouter(tags=["settings"])


@router.get("/settings", response_model=Settings)
def get_settings(ctx: AppContext = Depends(get_ctx)) -> Settings:
    return ctx.settings.get()


@router.put("/settings", response_model=Settings)
def put_settings(patch: dict[str, Any] = Body(...), ctx: AppContext = Depends(get_ctx)) -> Settings:
    try:
        candidate = ctx.settings.merged(patch)
    except ValidationError as exc:
        raise HTTPException(422, detail=_describe(exc)) from exc
    problem = check_library(candidate)
    if problem:
        raise HTTPException(422, detail=problem)
    saved = ctx.settings.save(candidate)
    ensure_inbox(saved)
    return saved


@router.get("/onboarding/suggestions", response_model=Suggestions)
def suggestions() -> Suggestions:
    env_file = discover_env_file()
    return Suggestions(
        library_root=str(suggest_library_root()),
        env_file=str(env_file) if env_file else None,
        contact_email=discover_contact_email(),
    )


@router.post("/library/preview", response_model=TemplatePreview)
def preview_templates(templates: TemplateSet) -> TemplatePreview:
    """Живой пример шаблонов путей: считает music-tidy, как при настоящей организации."""
    return preview(templates)


@router.get("/secrets/status")
def get_secrets_status(ctx: AppContext = Depends(get_ctx)) -> dict[str, bool]:
    return secrets_status(ctx.secrets)


@router.put("/secrets")
def put_secrets(values: dict[str, Optional[str]] = Body(...), ctx: AppContext = Depends(get_ctx)) -> dict[str, bool]:
    for name in values:
        try:
            validate_name(name)
        except KeyError as exc:
            raise HTTPException(422, detail=f"неизвестный ключ: {name}") from exc
    for name, value in values.items():
        clean = (value or "").strip() or None
        MASKER.add(clean)
        ctx.secrets.set(name, clean)
    status = secrets_status(ctx.secrets)
    ctx.bus.publish("secrets", status)
    return status


@router.get("/secrets/env-candidate", response_model=EnvCandidate)
def env_candidate() -> EnvCandidate:
    found = discover_env_file()
    return EnvCandidate(path=str(found) if found else None)


class ImportEnvRequest(BaseModel):
    path: Optional[str] = None


@router.post("/secrets/import-env", response_model=ImportEnvResult)
def post_import_env(request: ImportEnvRequest, ctx: AppContext = Depends(get_ctx)) -> ImportEnvResult:
    path = Path(request.path) if request.path else discover_env_file()
    if path is None or not path.is_file():
        raise HTTPException(404, detail="файл .env не найден")
    imported = import_env(ctx.secrets, path)
    for name in imported:
        MASKER.add(ctx.secrets.get(name))
    status = secrets_status(ctx.secrets)
    ctx.bus.publish("secrets", status)
    return ImportEnvResult(imported=list(imported), status=status)


@router.post("/secrets/verify", response_model=VerifyResult)
def verify(ctx: AppContext = Depends(get_ctx)) -> VerifyResult:
    return VerifyResult(
        lastfm=verify_lastfm(ctx.secrets.get("lastfm_api_key"), ctx.http_json),
        acoustid=verify_acoustid(ctx.secrets.get("acoustid_api_key"), ctx.http_json),
    )


@router.get("/presets", response_model=list[Preset])
def list_presets(ctx: AppContext = Depends(get_ctx)) -> list[Preset]:
    return ctx.presets.list()


class PresetCreate(BaseModel):
    name: str
    options: DownloadOptions


@router.post("/presets", response_model=Preset, status_code=201)
def create_preset(request: PresetCreate, ctx: AppContext = Depends(get_ctx)) -> Preset:
    try:
        return ctx.presets.create(request.name, request.options)
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.delete("/presets/{preset_id}", status_code=204)
def delete_preset(preset_id: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    try:
        ctx.presets.delete(preset_id)
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    except KeyError as exc:
        raise HTTPException(404, detail="пресет не найден") from exc
    return Response(status_code=204)


def _describe(exc: ValidationError) -> str:
    parts = []
    for error in exc.errors():
        location = ".".join(str(item) for item in error.get("loc", ()))
        message = str(error.get("msg")).removeprefix("Value error, ")
        parts.append(f"{location}: {message}" if location else message)
    return "; ".join(parts)
