"""События WebSocket: модель полезной нагрузки для каждого типа.

Сообщение шины: {"type": <тип>, "data": <нагрузка>, "ts": <время>}. Модели
попадают в OpenAPI (схема EventPayloads: тип события -> нагрузка), из неё
генерируются TS-типы. Тесты сверяют с моделями каждое опубликованное событие,
поэтому схема не расходится с кодом.
"""

from __future__ import annotations

from typing import Any, Literal, Optional

from fastapi import FastAPI
from pydantic import BaseModel, RootModel, ValidationError
from pydantic.json_schema import models_json_schema

from .api.schemas import ToolStatusDTO
from .collection.index import CollectionStatus
from .downloads.models import Job, JobItem
from .organize.dto import GroupDTO, RunDTO
from .settings import Settings

REF = "#/components/schemas/{model}"


class Empty(BaseModel):
    """Сигнал без данных: перечитать список."""


class HelloEvent(BaseModel):
    version: str


class SecretsEvent(RootModel[dict[str, bool]]):
    """Какие ключи API заданы."""


class JobRemovedEvent(BaseModel):
    id: str


class JobProgressEvent(BaseModel):
    """Частый прогресс трека, прореженный шиной."""

    id: str
    job_id: str
    state: Literal["downloading"]
    progress: float
    downloaded_bytes: int
    total_bytes: Optional[float] = None
    speed: Optional[float] = None
    eta: Optional[float] = None


class ToolInstallEvent(BaseModel):
    name: str
    state: Literal["started", "downloading", "done", "error"]
    done: Optional[int] = None
    total: Optional[int] = None
    status: Optional[ToolStatusDTO] = None
    message: Optional[str] = None


class YtdlpUpdateEvent(BaseModel):
    state: Literal["started", "done", "error"]
    message: Optional[str] = None
    versions: Optional[dict[str, str]] = None
    restart_required: Optional[bool] = None


class OrganizerEvent(BaseModel):
    busy: bool
    task: Optional[str] = None
    queued: int


class OrganizerProgressEvent(BaseModel):
    task: str
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    message: str = ""


class NoticeEvent(BaseModel):
    level: Literal["info", "warning", "error"]
    message: str
    kind: Optional[str] = None
    job_id: Optional[str] = None


class DecisionsEvent(BaseModel):
    count: int


class RunGroupEvent(BaseModel):
    run_id: str
    group: GroupDTO


class RunProgressEvent(BaseModel):
    run_id: str
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    message: str = ""


EVENT_PAYLOADS: dict[str, type[BaseModel]] = {
    "hello": HelloEvent,
    "settings": Settings,
    "secrets": SecretsEvent,
    "job": Job,
    "job_item": JobItem,
    "job_progress": JobProgressEvent,
    "job_removed": JobRemovedEvent,
    "tool_install": ToolInstallEvent,
    "ytdlp_update": YtdlpUpdateEvent,
    "organizer": OrganizerEvent,
    "organizer_progress": OrganizerProgressEvent,
    "notice": NoticeEvent,
    "decisions": DecisionsEvent,
    "inbox": Empty,
    "journals": Empty,
    "run": RunDTO,
    "run_group": RunGroupEvent,
    "run_progress": RunProgressEvent,
    "collection": CollectionStatus,
}


def validate_event(message: dict[str, Any]) -> Optional[str]:
    """Описание расхождения со схемой или None."""
    kind = message.get("type")
    model = EVENT_PAYLOADS.get(kind) if isinstance(kind, str) else None
    if model is None:
        return f"неизвестный тип события: {kind!r}"
    try:
        model.model_validate(message.get("data"))
    except ValidationError as exc:
        return f"{kind}: {exc}"
    return None


def add_event_schemas(openapi: dict[str, Any]) -> dict[str, Any]:
    """Дописывает в OpenAPI модели событий и сводную схему EventPayloads."""
    schemas = openapi.setdefault("components", {}).setdefault("schemas", {})
    models = sorted(set(EVENT_PAYLOADS.values()), key=lambda model: model.__name__)
    _, top = models_json_schema([(model, "serialization") for model in models], ref_template=REF)
    for name, definition in top.get("$defs", {}).items():
        schemas.setdefault(name, definition)
    schemas["EventPayloads"] = {
        "title": "EventPayloads",
        "type": "object",
        "properties": {kind: {"$ref": REF.format(model=model.__name__)} for kind, model in EVENT_PAYLOADS.items()},
        "required": list(EVENT_PAYLOADS),
    }
    return openapi


def install_event_schemas(app: FastAPI) -> None:
    """Подменяет app.openapi: схема строится один раз и сразу с событиями."""
    build = app.openapi

    def openapi() -> dict[str, Any]:
        if app.openapi_schema is None:
            add_event_schemas(build())
        return app.openapi_schema

    app.openapi = openapi
