# План 3a: оболочка приложения и основа интерфейса

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Окно My Music на Tauri 2 с Mica и своей строкой заголовка само запускает Python-бэкенд, следит за ним и перезапускает; интерфейс на React получает адрес и токен, держит WebSocket событий, показывает боковое меню со счётчиками, индикатор загрузок, баннер соединения, палитру команд и темы. Экраны «Загрузка», «Очередь», «Организация», «Настройки» пока пустые: их наполняют планы 3b, 3c, 3d.

**Architecture:** `app/` (pnpm): React 19 + TypeScript 6 + Vite 8 + Tailwind 4 + shadcn/ui (radix-nova). Типы API генерируются из OpenAPI бэкенда (`openapi-typescript`), запросы через `openapi-fetch`, кэш `@tanstack/react-query`, состояние интерфейса `zustand`, события через свой `EventSocket` с переподключением. `app/src-tauri/` (Rust): `Supervisor` запускает `python -m mymusic --port 0`, читает строку `MYMUSIC_READY`, держит процесс в Job Object, сообщает статус событием `backend://status`; команды для адреса бэкенда, акцента Windows, Mica, проводника и ссылок. Бэкенд получает модели ответов вместо словарей и схему событий `EventPayloads` в OpenAPI.

**Tech Stack:** Tauri 2 (крейты `2`, плагины dialog, notification, opener, clipboard-manager, single-instance, window-state, log), win32job 2, winreg 0.56, getrandom 0.4; React 19, TypeScript 6, Vite 8, Tailwind 4, shadcn 4 (radix-nova), lucide-react, sonner, cmdk, @tanstack/react-query 5, zustand 5, openapi-fetch 0.17, openapi-typescript 7, Vitest 5, Testing Library, jsdom; FastAPI/Pydantic на стороне бэкенда.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, разделы 1 (процессы и связь), 5 (интерфейс), 6 (API, ошибки, безопасность, тесты, разработка).

**Окружение:** корень `E:\Claude_projects\my-music`. Бэкенд: `backend\.venv\Scripts\python.exe` (планы 2a-2c выполнены, `mymusic` стоит в venv в режиме разработки). Фронтенд: Node 22, pnpm 10, команды из `app\`. Rust 1.97. Тесты бэкенда: `backend\.venv\Scripts\python.exe -m pytest -q` из `backend\`; фронтенда: `pnpm test` из `app\`; Rust: `cargo test` из `app\src-tauri\`.

## Global Constraints

- Окно 1280x820 по умолчанию, минимум 1024x680, позиция и размер запоминаются; `decorations: false`, Mica (`windowEffects: mica`), тень и скругления Windows 11 сохраняются.
- Строка заголовка 40 px; кнопки окна 46x40, закрытие краснеет; двойной клик по строке разворачивает окно.
- Боковое меню 232 px, свёрнутое 64 px: «Загрузка», «Очередь» (счётчик активных), «Организация» (счётчик решений), внизу «Настройки».
- Контент на слое `--layer` со скруглением 8 px в левом верхнем углу и рамкой.
- Токены (спецификация, раздел 5) переносятся значениями как есть: `--layer` `rgb(255 255 255 / 0.035)` / `rgb(255 255 255 / 0.55)`, `--card` `rgb(255 255 255 / 0.05)` / `rgb(255 255 255 / 0.8)`, `--popover` `#232329` / `#ffffff`, `--foreground` `#f4f4f6` / `#17171c`, `--muted-foreground` `rgb(244 244 246 / 0.66)` / `rgb(23 23 28 / 0.62)`, `--border` `rgb(255 255 255 / 0.08)` / `rgb(0 0 0 / 0.08)`, `--primary` `oklch(0.68 0.19 288)` / `oklch(0.54 0.23 288)`, `--success` `oklch(0.76 0.17 150)` / `oklch(0.55 0.15 150)`, `--destructive` `oklch(0.68 0.2 25)` / `oklch(0.56 0.22 27)`, `--info` `oklch(0.74 0.13 240)` / `oklch(0.55 0.16 245)`; запасной фон без Mica `#141417` / `#f3f3f5`. Отступления только по контрасту AA, см. Task 2.
- Компонентные токены: `--titlebar-height: 40px`, `--sidebar-width: 232px`, `--sidebar-width-collapsed: 64px`, `--radius: 8px` (контролы 6 px, диалоги 12 px), `--progress-height: 4px`.
- Типографика: Inter Variable из `@fontsource-variable/inter`, запасной Segoe UI Variable; шкала 12, 13, 14, 16, 20, 28; веса 400/500/600; табличные цифры для чисел.
- Движение: 120 мс наведение, 180 мс появление (`cubic-bezier(0.16, 1, 0.3, 1)`), 140 мс исчезновение; смена экрана кроссфейд со сдвигом 6 px; прогресс через `transform`; при `prefers-reduced-motion` только короткие фейды.
- Клавиши: Ctrl+K палитра, Ctrl+1..3 разделы, Ctrl+, настройки, Esc закрывает диалоги. Сочетания по `KeyboardEvent.code`, чтобы работали в русской раскладке.
- Фокус: видимое кольцо 2 px акцентом со смещением 2 px. Иконки lucide-react, штрих 1.75, размеры 16/18/20; у иконочных кнопок `aria-label` и подсказка. Статус всегда иконкой и текстом.
- Тосты Sonner справа внизу, 4 секунды, с действиями.
- Бэкенд только на `127.0.0.1`; HTTP с `Authorization: Bearer <token>`, WebSocket и медиа с параметром `t`. Токен 32 случайных байта в hex, через `MYMUSIC_TOKEN`.
- Бэкенд перезапускается до 3 раз за 60 секунд, дальше ошибка с кнопкой «Открыть логи». Код выхода 75 означает плановый перезапуск. Процесс бэкенда в Job Object с `KILL_ON_JOB_CLOSE`.
- CSP: `default-src 'self'`, `connect-src` для `127.0.0.1` (http и ws) и IPC, `img-src 'self' data: blob: https: http://127.0.0.1:*`, `media-src` для `127.0.0.1`.
- Capabilities минимальные: окно, выбор папки, уведомления, чтение текста из буфера, лог. Проводник и ссылки только через свои команды Rust с проверкой аргументов.
- Крейты Tauri и плагинов версии `2` (на crates.io уже лежат альфы 3.0, их не брать).
- Тексты интерфейса по-русски; ни в коде, ни в текстах, ни в коммитах нет длинного тире (U+2014) и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; без push.

## Review Focus

1. Python-бэкенд падает сразу после старта (сломан venv, занят файл базы): оболочка не крутит перезапуски бесконечно, после третьего падения за минуту интерфейс показывает ошибку с «Открыть логи» и «Перезапустить». Тесты: `CrashPolicy` (Task 7), `bannerView` для `failed` (Task 5).
2. Окно закрыли или убили во время загрузки: процесс Python и его ffmpeg завершаются вместе с окном. Проверка: шаг e2e в Task 7 (процесс бэкенда исчез после закрытия окна).
3. Бэкенд перезапустился на новом порту (обновление yt-dlp, код 75): интерфейс без перезагрузки берёт новый адрес и переподключает WebSocket, кэш перечитывается. Тест: `useBackendConnection` (Task 6).
4. Событие пришло раньше, чем загрузился список, или про задание, которого нет в кэше: ничего не падает, список догружается сам. Тесты: `upsertJob`/`patchJobItem` с пустым кэшем (Task 4), `useEventSync` (Task 6).
5. Пользователь в русской раскладке жмёт Ctrl+K или печатает в поле ввода: палитра открывается, буквенные клавиши в полях ввода не перехватываются. Тест: `matchHotkey` и `useHotkeys` (Task 5).

---

### Task 1: Бэкенд: модели ответов и схема событий

**Files:**
- Create: `backend/mymusic/api/schemas.py`, `backend/mymusic/event_schemas.py`
- Modify: `backend/mymusic/api/system.py` (целиком), `backend/mymusic/api/settings_api.py`, `backend/mymusic/api/tools_api.py`, `backend/mymusic/api/downloads_api.py`, `backend/mymusic/api/organize_api.py`, `backend/mymusic/app.py`, `backend/mymusic/downloads/manager.py` (событие прогресса), `backend/pyproject.toml` (маркер), `backend/tests/conftest.py` (страж схемы событий), `backend/tests/test_api_core.py`, `backend/tests/test_events.py`, `backend/tests/test_manager.py`
- Test: `backend/tests/test_event_schemas.py`

**Interfaces:**
- Produces:
  - Модели ответов в `mymusic.api.schemas`: `RuntimeInfo`, `Health`, `OkResult`, `StartedResult`, `QueuedResult`, `RemovedResult`, `TrashedResult`, `Suggestions`, `EnvCandidate`, `ImportEnvResult`, `VerifyResult`, `ToolStatusDTO`, `ToolsDTO`, `UpdateCheck`, `YoutubeCheck`, `AcceptResult`, `UndoResult`.
  - `mymusic.event_schemas`: `EVENT_PAYLOADS: dict[str, type[BaseModel]]`, `validate_event(message) -> Optional[str]`, `add_event_schemas(openapi) -> dict`, `install_event_schemas(app)`; модели `Empty`, `HelloEvent`, `SecretsEvent`, `JobRemovedEvent`, `JobProgressEvent`, `ToolInstallEvent`, `YtdlpUpdateEvent`, `OrganizerEvent`, `OrganizerProgressEvent`, `NoticeEvent`, `DecisionsEvent`, `RunGroupEvent`, `RunProgressEvent`.
  - OpenAPI содержит `components.schemas.EventPayloads`: объект, где ключ это тип события, а значение `$ref` на модель нагрузки. Типы событий: `hello`, `settings`, `secrets`, `job`, `job_item`, `job_progress`, `job_removed`, `tool_install`, `ytdlp_update`, `organizer`, `organizer_progress`, `notice`, `decisions`, `inbox`, `journals`, `run`, `run_group`, `run_progress`.
  - Частый прогресс трека теперь приходит событием `job_progress` (`id`, `job_id`, `state: "downloading"`, `progress`, `downloaded_bytes`, `total_bytes`, `speed`, `eta`); `job_item` всегда несёт полный `JobItem`.
  - Фикстура pytest `event_schema_guard` (autouse): список расхождений; тест падает, если хоть одно опубликованное событие не совпало со схемой. Маркер `any_events` отключает проверку.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_event_schemas.py`

```python
"""Схемы событий WebSocket и типизированные ответы в OpenAPI."""

from __future__ import annotations

from mymusic.event_schemas import EVENT_PAYLOADS, validate_event


def test_known_event_passes():
    assert validate_event({"type": "decisions", "data": {"count": 2}, "ts": 1.0}) is None


def test_unknown_type_reported():
    problem = validate_event({"type": "nope", "data": {}, "ts": 1.0})
    assert problem is not None and "неизвестный тип" in problem


def test_bad_payload_reported():
    problem = validate_event({"type": "decisions", "data": {"count": "много"}, "ts": 1.0})
    assert problem is not None and problem.startswith("decisions")


def test_progress_payload_shape():
    data = {"id": "i1", "job_id": "j1", "state": "downloading", "progress": 0.5,
            "downloaded_bytes": 10, "total_bytes": 20.0, "speed": 1.5, "eta": 3}
    assert validate_event({"type": "job_progress", "data": data, "ts": 1.0}) is None


def test_guard_sees_published_events(event_schema_guard):
    from mymusic.events import EventBus

    bus = EventBus()
    bus.publish("nope", {})
    bus.close()
    assert event_schema_guard == ["неизвестный тип события: 'nope'"]
    event_schema_guard.clear()


def test_openapi_has_event_payloads(ctx):
    from mymusic.app import create_app

    schema = create_app(ctx).openapi()
    components = schema["components"]["schemas"]
    payloads = components["EventPayloads"]
    assert set(payloads["properties"]) == set(EVENT_PAYLOADS)
    assert set(payloads["required"]) == set(EVENT_PAYLOADS)
    for reference in payloads["properties"].values():
        assert reference["$ref"].rsplit("/", 1)[1] in components


def test_openapi_has_typed_responses(ctx):
    from mymusic.app import create_app

    paths = create_app(ctx).openapi()["paths"]

    def response(path: str, method: str) -> str:
        content = paths[path][method]["responses"]
        status = "200" if "200" in content else "202"
        return content[status]["content"]["application/json"]["schema"]["$ref"].rsplit("/", 1)[1]

    assert response("/api/health", "get") == "Health"
    assert response("/api/tools", "get") == "ToolsDTO"
    assert response("/api/youtube/check", "post") == "YoutubeCheck"
    assert response("/api/organize/journals/{name}/undo", "post") == "UndoResult"
    assert response("/api/onboarding/suggestions", "get") == "Suggestions"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_event_schemas.py -q` (из `backend\`)
Expected: FAIL при сборе: `ModuleNotFoundError: No module named 'mymusic.event_schemas'`.

- [ ] **Step 3: Модели ответов**

**File:** `backend/mymusic/api/schemas.py`

```python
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
```

- [ ] **Step 4: Схема событий**

**File:** `backend/mymusic/event_schemas.py`

```python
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
```

- [ ] **Step 5: Маршруты отдают модели**

**File:** `backend/mymusic/api/system.py`

```python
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
```

В `backend/mymusic/api/settings_api.py`: после `from .deps import get_ctx` добавить `from .schemas import EnvCandidate, ImportEnvResult, Suggestions, VerifyResult` и заменить четыре маршрута:

```python
@router.get("/onboarding/suggestions", response_model=Suggestions)
def suggestions() -> Suggestions:
    env_file = discover_env_file()
    return Suggestions(
        library_root=str(suggest_library_root()),
        env_file=str(env_file) if env_file else None,
        contact_email=discover_contact_email(),
    )
```

```python
@router.get("/secrets/env-candidate", response_model=EnvCandidate)
def env_candidate() -> EnvCandidate:
    found = discover_env_file()
    return EnvCandidate(path=str(found) if found else None)
```

```python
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
```

```python
@router.post("/secrets/verify", response_model=VerifyResult)
def verify(ctx: AppContext = Depends(get_ctx)) -> VerifyResult:
    return VerifyResult(
        lastfm=verify_lastfm(ctx.secrets.get("lastfm_api_key"), ctx.http_json),
        acoustid=verify_acoustid(ctx.secrets.get("acoustid_api_key"), ctx.http_json),
    )
```

В `backend/mymusic/api/tools_api.py`: после `from .deps import get_ctx` добавить `from .schemas import RuntimeInfo, StartedResult, ToolsDTO, ToolStatusDTO, UpdateCheck` и заменить маршруты:

```python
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
        raise HTTPException(502, detail=f"не удалось проверить обновления: {exc}") from exc
    ctx.settings.update({"tools": {"ytdlp_last_check": datetime.now().isoformat(timespec="seconds")}})
    return UpdateCheck(**info.to_dict())
```

В `update_ytdlp`: декоратор `@router.post("/tools/ytdlp/update", status_code=202, response_model=StartedResult)`, аннотация `-> StartedResult`, последняя строка `return StartedResult(started=True)`. В `install_tool`: декоратор `@router.post("/tools/{name}/install", status_code=202, response_model=StartedResult)`, аннотация `-> StartedResult`, последняя строка `return StartedResult(started=ctx.tools.install(name) is not None)`.

В `backend/mymusic/api/downloads_api.py`: после `from .deps import get_ctx` добавить `from .schemas import RemovedResult, YoutubeCheck` и заменить два маршрута:

```python
@router.post("/youtube/check", response_model=YoutubeCheck)
def youtube_check(ctx: AppContext = Depends(get_ctx)) -> YoutubeCheck:
    return YoutubeCheck(**ctx.prober.check_access())
```

```python
@router.post("/jobs/clear-finished", response_model=RemovedResult)
def clear_finished(ctx: AppContext = Depends(get_ctx)) -> RemovedResult:
    return RemovedResult(removed=ctx.downloads.clear_finished())
```

В `backend/mymusic/api/organize_api.py`: после `from .deps import get_ctx` добавить `from .schemas import AcceptResult, QueuedResult, RemovedResult, TrashedResult, UndoResult` и заменить пять маршрутов:

```python
@router.post("/organize/inbox/reidentify", status_code=202, response_model=QueuedResult)
def reidentify(request: ReidentifyRequest, ctx: AppContext = Depends(get_ctx)) -> QueuedResult:
    _call(lambda: ctx.organizer.reidentify(request.paths, request.mode))
    return QueuedResult(queued=True)


@router.post("/organize/inbox/accept", response_model=AcceptResult)
def accept(request: PathsRequest, ctx: AppContext = Depends(get_ctx)) -> AcceptResult:
    return AcceptResult(**_call(lambda: ctx.organizer.accept(request.paths).result(timeout=WAIT)))


@router.post("/organize/inbox/trash", response_model=TrashedResult)
def trash(request: PathsRequest, ctx: AppContext = Depends(get_ctx)) -> TrashedResult:
    return TrashedResult(trashed=_call(lambda: ctx.organizer.trash(request.paths)))
```

```python
@router.post("/organize/journals/{name}/undo", response_model=UndoResult)
def undo(name: str, request: UndoRequest, ctx: AppContext = Depends(get_ctx)) -> UndoResult:
    return UndoResult(**_call(lambda: ctx.organizer.undo(name, request.dry_run).result(timeout=WAIT)))


@router.post("/organize/choices/clear", response_model=RemovedResult)
def clear_choices(ctx: AppContext = Depends(get_ctx)) -> RemovedResult:
    return RemovedResult(removed=_call(lambda: ctx.organizer.clear_choices().result(timeout=WAIT)))
```

В `backend/mymusic/app.py`: импорт `from .event_schemas import install_event_schemas` рядом с `from .context import AppContext`; в `create_app` сразу после `register(app)` строка `install_event_schemas(app)`.

- [ ] **Step 6: Прогресс трека отдельным событием**

В `backend/mymusic/downloads/manager.py`, метод `_progress_hook`, вызов `self.bus.publish_throttled(...)` получает тип `"job_progress"` вместо `"job_item"`:

```python
                self.bus.publish_throttled(
                    f"item:{item.id}", "job_progress",
                    {"id": item.id, "job_id": item.job_id, "state": "downloading", **fields},
                )
```

Ключ прореживания прежний (`item:{id}`): полное событие `job_item` из `_update` по-прежнему отменяет ждущий прогресс через `supersede`.

В `backend/tests/test_manager.py`, тест одиночной загрузки, после строки `assert any(event["type"] == "job_item" for event in env["events"])` добавить:

```python
    assert any(event["type"] == "job_progress" and 0 < event["data"]["progress"] < 1 for event in env["events"])
```

- [ ] **Step 7: Страж схемы событий в тестах**

В `backend/pyproject.toml` строка маркеров становится:

```toml
markers = ["network: тесты, которым нужен интернет", "any_events: тест публикует события вне схемы (тесты самой шины)"]
```

В `backend/tests/conftest.py` после фикстуры `paths` добавить:

```python
@pytest.fixture(autouse=True)
def event_schema_guard(request, monkeypatch):
    """Каждое событие, опубликованное в тесте, должно совпадать со схемой из OpenAPI."""
    from mymusic.event_schemas import validate_event
    from mymusic.events import EventBus

    problems: list[str] = []
    if request.node.get_closest_marker("any_events"):
        yield problems
        return
    deliver = EventBus._deliver

    def checked(self, message):
        problem = validate_event(message)
        if problem:
            problems.append(problem)
        deliver(self, message)

    monkeypatch.setattr(EventBus, "_deliver", checked)
    yield problems
    assert not problems, "события не по схеме:\n" + "\n".join(problems)
```

В `backend/tests/test_events.py` (тесты самой шины публикуют произвольные типы) после `from mymusic.events import EventBus` добавить строки `import pytest` (в блок импортов, перед `from mymusic...`) и:

```python
pytestmark = pytest.mark.any_events
```

В `backend/tests/test_api_core.py` тест `test_websocket_receives_published` публикует событие по схеме:

```python
    def test_websocket_receives_published(self, client, ctx, token):
        with client.websocket_connect(f"/ws?t={token}") as ws:
            assert ws.receive_json()["type"] == "hello"
            ctx.bus.publish("decisions", {"count": 3})
            message = ws.receive_json()
        assert message["type"] == "decisions"
        assert message["data"] == {"count": 3}
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `.\.venv\Scripts\python.exe -m pytest -q` (из `backend\`)
Expected: PASS, все тесты (было 247, стало 254), страж не нашёл расхождений. Если страж нашёл расхождение в существующем потоке, исправляется модель в `event_schemas.py` (нагрузку в коде публикации не трогать без причины), и запуск повторяется.

Run: `.\.venv\Scripts\python.exe -m pyflakes mymusic tests`
Expected: пусто.

Run: `.\.venv\Scripts\python.exe -m mymusic --openapi $env:TEMP\mymusic-openapi.json` и затем `.\.venv\Scripts\python.exe -c "import json,os; d=json.load(open(os.path.join(os.environ['TEMP'],'mymusic-openapi.json'),encoding='utf-8')); print(sorted(d['components']['schemas']['EventPayloads']['properties']))"`
Expected: список из 18 типов событий.

- [ ] **Step 9: Commit**

```bash
git add backend/mymusic/api/schemas.py backend/mymusic/event_schemas.py backend/mymusic/api backend/mymusic/app.py backend/mymusic/downloads/manager.py backend/pyproject.toml backend/tests
git commit -m "Type API responses and publish WebSocket event schemas in OpenAPI" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Каркас фронтенда, токены и тема

**Files:**
- Create (генераторами): `app/` из шаблона `create-vite` react-ts, `app/components.json` и `app/src/components/ui/*` из shadcn
- Create: `app/vite.config.ts`, `app/tsconfig.json`, `app/tsconfig.app.json`, `app/index.html`, `app/public/theme-init.js`, `app/src/index.css`, `app/src/main.tsx`, `app/src/app/App.tsx`, `app/src/app/theme.tsx`, `app/src/components/ui/sonner.tsx` (замена сгенерированного), `app/src/env.d.ts`, `app/src/test/setup.ts`
- Delete: `app/src/App.tsx`, `app/src/App.css`, `app/src/assets/`, `app/public/vite.svg` и прочие картинки шаблона в `app/public/`
- Test: `app/src/app/theme.test.tsx`

**Interfaces:**
- Produces:
  - Скрипты `app/package.json`: `dev`, `build` (`tsc -b && vite build`), `lint`, `test` (`vitest run`), `typecheck` (`tsc -b`), `gen:api` (`node scripts/gen-api.mjs`, файл появится в Task 4), `tauri`.
  - Алиас `@/` -> `app/src/`.
  - CSS-токены (`:root` светлая, `.dark` тёмная) и утилиты Tailwind: цвета `window`, `layer`, `background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `success`, `warning`, `info`, `border`, `input`, `ring`; размеры текста `text-caption` (12), `text-small` (13), `text-body` (14), `text-subtitle` (16), `text-title` (20), `text-display` (28); `ease-emphasized`; анимации `animate-page-in`, `animate-rise-in`; шрифт `font-chrome` (глифы кнопок окна). Атрибуты `<html>`: класс `dark`, `data-mica="on|off"`, `data-accent="system"` с переменными `--accent-system*`.
  - `app/src/app/theme.tsx`: `type ThemeChoice = "system" | "light" | "dark"`, `ThemeProvider`, `useTheme(): { theme: ThemeChoice; resolved: "light" | "dark"; setTheme(theme) }`, ключ хранилища `mymusic-theme`.
  - `Toaster` из `@/components/ui/sonner` берёт тему из `useTheme`.

- [ ] **Step 1: Создать проект Vite и поставить зависимости**

Из корня репозитория (PowerShell):

```powershell
pnpm dlx create-vite@latest app --template react-ts --no-interactive
cd app
pnpm install
pnpm add @tanstack/react-query zustand openapi-fetch @tauri-apps/api @tauri-apps/plugin-dialog @tauri-apps/plugin-notification @tauri-apps/plugin-clipboard-manager @tauri-apps/plugin-log @fontsource-variable/inter
pnpm add -D tailwindcss @tailwindcss/vite @types/node vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom openapi-typescript @tauri-apps/cli
npm pkg set name=my-music version=0.1.0
npm pkg set scripts.test="vitest run" scripts.typecheck="tsc -b" "scripts.gen:api=node scripts/gen-api.mjs" scripts.tauri=tauri
```

Expected: `app/package.json`, `app/pnpm-lock.yaml`, `app/node_modules/`; команды без ошибок.

- [ ] **Step 2: Конфигурация Vite и TypeScript**

**File:** `app/vite.config.ts`

```ts
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

const host = process.env.TAURI_DEV_HOST

// Порт 1420 ждёт Tauri (devUrl), src-tauri не отслеживается.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  clearScreen: false,
  envPrefix: ["VITE_", "TAURI_ENV_"],
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
  },
})
```

**File:** `app/tsconfig.json`

```json
{
  "files": [],
  "references": [{ "path": "./tsconfig.app.json" }, { "path": "./tsconfig.node.json" }],
  "compilerOptions": {
    "paths": { "@/*": ["./src/*"] }
  }
}
```

**File:** `app/tsconfig.app.json`

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023", "DOM"],
    "module": "esnext",
    "types": ["vite/client"],
    "allowArbitraryExtensions": true,
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true,
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["src"]
}
```

Временный `app/src/index.css` для инициализации shadcn (на следующем шаге заменяется):

```powershell
Set-Content -Path src/index.css -Value '@import "tailwindcss";' -Encoding utf8
```

- [ ] **Step 3: shadcn/ui**

```powershell
pnpm dlx shadcn@latest init -t vite -b radix -p nova -y --no-monorepo --pointer
pnpm dlx shadcn@latest add button input textarea badge card dialog dropdown-menu popover tooltip tabs switch slider select checkbox progress scroll-area separator skeleton sonner toggle-group toggle command sheet alert label radio-group collapsible alert-dialog input-group --yes
pnpm remove @fontsource-variable/geist next-themes
node -e "const fs=require('fs');for(const [f,a,b] of [['src/components/ui/dialog.tsx','rounded-xl bg-popover','rounded-2xl bg-popover'],['src/components/ui/alert-dialog.tsx','rounded-xl bg-popover','rounded-2xl bg-popover'],['src/components/ui/command.tsx','rounded-xl!','rounded-2xl!']]){const t=fs.readFileSync(f,'utf8');if(t.includes(a))fs.writeFileSync(f,t.split(a).join(b));else console.log('нет шаблона в',f)}"
Remove-Item -Recurse -Force src/App.tsx, src/App.css, src/assets
Get-ChildItem public -File | Remove-Item -Force
```

Expected: `components.json` со стилем `radix-nova`, 29 файлов в `src/components/ui/`, `src/lib/utils.ts`. Диалоги получили скругление 12 px (`rounded-2xl`); если команда сообщила «нет шаблона», в этом файле класс скругления содержимого диалога вручную меняется с `rounded-xl` на `rounded-2xl`.

- [ ] **Step 4: Токены, тема, точка входа**

**File:** `app/src/index.css`

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "@fontsource-variable/inter";

@custom-variant dark (&:is(.dark *));

/* Шкала текста, движение и шрифт кнопок окна (спецификация, раздел 5). */
@theme {
  --font-chrome: "Segoe Fluent Icons", "Segoe MDL2 Assets", sans-serif;

  --text-caption: 12px;
  --text-caption--line-height: 1.45;
  --text-small: 13px;
  --text-small--line-height: 1.45;
  --text-body: 14px;
  --text-body--line-height: 1.5;
  --text-subtitle: 16px;
  --text-subtitle--line-height: 1.45;
  --text-title: 20px;
  --text-title--line-height: 1.35;
  --text-display: 28px;
  --text-display--line-height: 1.2;

  --ease-emphasized: cubic-bezier(0.16, 1, 0.3, 1);
  --animate-page-in: page-in 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
  --animate-rise-in: rise-in 180ms cubic-bezier(0.16, 1, 0.3, 1) both;

  @keyframes page-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  @keyframes rise-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
}

@theme inline {
  --font-sans: "Inter Variable", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
  --font-heading: var(--font-sans);

  --color-window: var(--window);
  --color-layer: var(--layer);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-success: var(--success);
  --color-warning: var(--warning);
  --color-info: var(--info);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);

  /* Контролы 6 px, карточки 8 px, диалоги 12 px. */
  --radius-sm: 4px;
  --radius-md: 6px;
  --radius-lg: 6px;
  --radius-xl: 8px;
  --radius-2xl: 12px;
  --radius-3xl: 16px;
  --radius-4xl: 20px;
}

/* Светлая тема. --window прозрачный: под ним Mica; без Mica берётся --window-fallback. */
:root {
  color-scheme: light;
  --window: transparent;
  --window-fallback: #f3f3f5;
  --layer: rgb(255 255 255 / 0.55);
  --background: #f7f7f9;
  --foreground: #17171c;
  --card: rgb(255 255 255 / 0.8);
  --card-foreground: var(--foreground);
  --popover: #ffffff;
  --popover-foreground: var(--foreground);
  --primary: oklch(0.54 0.23 288);
  --primary-foreground: #ffffff;
  --secondary: rgb(0 0 0 / 0.045);
  --secondary-foreground: var(--foreground);
  --muted: rgb(0 0 0 / 0.045);
  --muted-foreground: rgb(23 23 28 / 0.62);
  --accent: rgb(0 0 0 / 0.05);
  --accent-foreground: var(--foreground);
  --destructive: oklch(0.56 0.22 27);
  --success: oklch(0.55 0.15 150);
  --warning: oklch(0.56 0.14 65);
  --info: oklch(0.55 0.16 245);
  --border: rgb(0 0 0 / 0.08);
  --input: rgb(0 0 0 / 0.14);
  --ring: var(--primary);
  --scrollbar: rgb(0 0 0 / 0.24);

  --radius: 8px;
  --titlebar-height: 40px;
  --sidebar-width: 232px;
  --sidebar-width-collapsed: 64px;
  --progress-height: 4px;
}

/* Тёмная тема. Текст на заливке акцента тёмный, как у кнопок с акцентом в Windows 11. */
.dark {
  color-scheme: dark;
  --window-fallback: #141417;
  --layer: rgb(255 255 255 / 0.035);
  --background: #1c1c21;
  --foreground: #f4f4f6;
  --card: rgb(255 255 255 / 0.05);
  --popover: #232329;
  --primary: oklch(0.68 0.19 288);
  --primary-foreground: #120f1a;
  --secondary: rgb(255 255 255 / 0.06);
  --muted: rgb(255 255 255 / 0.06);
  --muted-foreground: rgb(244 244 246 / 0.66);
  --accent: rgb(255 255 255 / 0.07);
  --destructive: oklch(0.68 0.2 25);
  --success: oklch(0.76 0.17 150);
  --warning: oklch(0.82 0.16 80);
  --info: oklch(0.74 0.13 240);
  --border: rgb(255 255 255 / 0.08);
  --input: rgb(255 255 255 / 0.12);
  --scrollbar: rgb(255 255 255 / 0.24);
}

/* Mica недоступна (Windows 10, отключена прозрачность, браузер): непрозрачный фон. */
:root[data-mica="off"] {
  --window: var(--window-fallback);
}

/* Системный акцент Windows вместо фирменного. */
:root[data-accent="system"] {
  --primary: var(--accent-system);
  --primary-foreground: var(--accent-system-foreground);
}

:root.dark[data-accent="system"] {
  --primary: var(--accent-system-dark);
  --primary-foreground: var(--accent-system-dark-foreground);
}

@layer base {
  * {
    @apply border-border outline-ring/50;
    scrollbar-width: thin;
    scrollbar-color: var(--scrollbar) transparent;
  }
  html,
  body,
  #root {
    height: 100%;
  }
  html {
    @apply font-sans;
  }
  body {
    @apply bg-window text-body text-foreground antialiased;
    overflow: hidden;
  }
  button:not(:disabled),
  [role="button"]:not(:disabled) {
    cursor: pointer;
  }
  ::selection {
    background: color-mix(in oklch, var(--primary) 32%, transparent);
  }
}

@keyframes reduced-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .animate-page-in,
  .animate-rise-in {
    animation: reduced-fade 120ms ease-out both;
  }
}
```

**File:** `app/index.html`

```html
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="dark light" />
    <title>My Music</title>
    <script src="/theme-init.js"></script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**File:** `app/public/theme-init.js`

```js
// Тема до загрузки интерфейса: окно не мигает светлым фоном.
;(function () {
  try {
    var choice = localStorage.getItem("mymusic-theme") || "system"
    var prefersDark = !window.matchMedia || window.matchMedia("(prefers-color-scheme: dark)").matches
    if (choice === "dark" || (choice === "system" && prefersDark)) {
      document.documentElement.classList.add("dark")
    }
  } catch (error) {
    document.documentElement.classList.add("dark")
  }
})()
```

**File:** `app/src/app/theme.tsx`

```tsx
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from "react"

export type ThemeChoice = "system" | "light" | "dark"

interface ThemeContextValue {
  theme: ThemeChoice
  resolved: "light" | "dark"
  setTheme: (theme: ThemeChoice) => void
}

const STORAGE_KEY = "mymusic-theme"
const DARK_QUERY = "(prefers-color-scheme: dark)"
const ThemeContext = createContext<ThemeContextValue | null>(null)

function storedTheme(): ThemeChoice {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === "light" || value === "dark" || value === "system" ? value : "system"
  } catch {
    return "system"
  }
}

/** Без matchMedia (тесты, старый WebView) тема считается тёмной: так задумана студия. */
function systemPrefersDark(): boolean {
  return window.matchMedia?.(DARK_QUERY)?.matches ?? true
}

/**
 * Тема интерфейса: класс dark на html и color-scheme. Своя реализация вместо
 * next-themes: та вставляет inline-скрипт, который запрещает CSP приложения.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(storedTheme)
  const [prefersDark, setPrefersDark] = useState(systemPrefersDark)

  useEffect(() => {
    const query = window.matchMedia?.(DARK_QUERY)
    if (!query) return
    const onChange = () => setPrefersDark(query.matches)
    query.addEventListener("change", onChange)
    return () => query.removeEventListener("change", onChange)
  }, [])

  const resolved = theme === "system" ? (prefersDark ? "dark" : "light") : theme

  useLayoutEffect(() => {
    const root = document.documentElement
    root.classList.toggle("dark", resolved === "dark")
    root.style.colorScheme = resolved
  }, [resolved])

  const setTheme = useCallback((next: ThemeChoice) => {
    setThemeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Хранилище недоступно: тема живёт до перезапуска.
    }
  }, [])

  const value = useMemo(() => ({ theme, resolved, setTheme }), [theme, resolved, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) throw new Error("useTheme вызван вне ThemeProvider")
  return value
}
```

**File:** `app/src/components/ui/sonner.tsx`

```tsx
import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react"
import type { CSSProperties } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useTheme } from "@/app/theme"

function Toaster(props: ToasterProps) {
  const { resolved } = useTheme()

  return (
    <Sonner
      theme={resolved}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-success" />,
        info: <InfoIcon className="size-4 text-info" />,
        warning: <TriangleAlertIcon className="size-4 text-warning" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as CSSProperties
      }
      toastOptions={{ classNames: { toast: "cn-toast" } }}
      {...props}
    />
  )
}

export { Toaster }
```

**File:** `app/src/app/App.tsx`

```tsx
import { ThemeProvider } from "./theme"

export function App() {
  return (
    <ThemeProvider>
      <div className="flex h-full items-center justify-center text-display font-semibold">My Music</div>
    </ThemeProvider>
  )
}
```

**File:** `app/src/main.tsx`

```tsx
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app/App"
import "./index.css"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

**File:** `app/src/env.d.ts`

```ts
interface ImportMetaEnv {
  /** Адрес бэкенда для работы в браузере без Tauri, например http://127.0.0.1:8765 */
  readonly VITE_BACKEND_URL?: string
  /** Токен того же бэкенда (запуск с --dev --token) */
  readonly VITE_BACKEND_TOKEN?: string
}
```

**File:** `app/src/test/setup.ts`

```ts
import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

// jsdom не умеет ResizeObserver и scrollIntoView, а Radix и cmdk их вызывают.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= function scrollIntoView() {}

afterEach(() => {
  cleanup()
  localStorage.clear()
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  document.documentElement.removeAttribute("data-accent")
  document.documentElement.removeAttribute("data-mica")
})
```

- [ ] **Step 5: Write the failing test**

**File:** `app/src/app/theme.test.tsx`

```tsx
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { ThemeProvider, useTheme } from "./theme"

function Probe() {
  const { theme, resolved, setTheme } = useTheme()
  return (
    <div>
      <span data-testid="state">{`${theme}/${resolved}`}</span>
      <button type="button" onClick={() => setTheme("light")}>
        light
      </button>
    </div>
  )
}

describe("ThemeProvider", () => {
  it("берёт сохранённую тему и ставит класс dark", () => {
    localStorage.setItem("mymusic-theme", "dark")
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId("state")).toHaveTextContent("dark/dark")
    expect(document.documentElement).toHaveClass("dark")
  })

  it("переключает и запоминает тему", async () => {
    localStorage.setItem("mymusic-theme", "dark")
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    await userEvent.click(screen.getByRole("button", { name: "light" }))
    expect(document.documentElement).not.toHaveClass("dark")
    expect(localStorage.getItem("mymusic-theme")).toBe("light")
  })

  it("системная тема без matchMedia считается тёмной", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId("state")).toHaveTextContent("system/dark")
  })
})
```

Порядок для TDD: тест пишется до `theme.tsx` из Step 4, если шаги выполняются по одному; при извлечении файлов из плана разом запустить тест с временно переименованным `theme.tsx`, увидеть падение импорта, вернуть файл.

- [ ] **Step 6: Run tests and build**

Run: `pnpm test` (из `app\`)
Expected: PASS, 3 теста.

Run: `pnpm build`
Expected: `tsc -b` без ошибок, `vite build` пишет `dist/`.

Run: `pnpm lint`
Expected: без ошибок (предупреждения в сгенерированных `components/ui` допустимы).

- [ ] **Step 7: Commit**

```bash
git add app
git commit -m "Scaffold the React app: Vite, Tailwind tokens, shadcn components, theme provider" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 3: Утилиты и базовые компоненты

**Files:**
- Create: `app/src/lib/accent.ts`, `app/src/lib/format.ts`, `app/src/lib/url.ts`, `app/src/lib/platform.ts`, `app/src/lib/logging.ts`
- Create: `app/src/components/common/AppMark.tsx`, `app/src/components/common/Kbd.tsx`, `app/src/components/common/ProgressBar.tsx`, `app/src/components/common/ProgressRing.tsx`, `app/src/components/common/CountBadge.tsx`, `app/src/components/common/PageHeader.tsx`, `app/src/components/common/Page.tsx`, `app/src/components/common/EmptyState.tsx`
- Test: `app/src/lib/accent.test.ts`, `app/src/lib/format.test.ts`, `app/src/lib/url.test.ts`, `app/src/lib/platform.test.ts`, `app/src/components/common/ProgressBar.test.tsx`

**Interfaces:**
- Produces:
  - `accent.ts`: `parseHex(value) -> Rgb | null`, `toHex(rgb)`, `mix(a, b, weight)`, `luminance(rgb)`, `contrast(a, b)`, `readableOn(rgb) -> "#ffffff" | "#000000"`, `systemAccentVars(hex) -> Record<string, string> | null` (ключи `--accent-system`, `--accent-system-foreground`, `--accent-system-dark`, `--accent-system-dark-foreground`).
  - `format.ts`: `formatDuration(seconds)`, `formatBytes(bytes)`, `formatSpeed(bytesPerSecond)`, `formatPercent(value)`, `plural(count, forms)`, `countLabel(count, forms)`, формы `TRACKS`, `FILES`, `JOBS`, `GROUPS`, `formatDate(date, now?)`, `formatRelative(iso, now?)`.
  - `url.ts`: `type Source`, `SOURCE_LABELS`, `extractUrls(text) -> string[]`, `parseInput(text) -> ParsedInput` (`empty` | `urls` | `search`), `sourceOf(url) -> Source`.
  - `platform.ts`: `isTauri()`, `platformInfo() -> { mica, build }`, `systemAccent()`, `setWindowTheme(theme | null)`, `openFolder(path)`, `revealPath(path)`, `openUrl(url)`, `openLogs()`, `pickFolder(title, defaultPath?)`, `readClipboardText()`, `notifyInBackground(title, body)`, `installDesktopBehaviour()`. Команды Rust с теми же именами появятся в Task 7: `platform_info`, `system_accent`, `open_folder {path}`, `reveal_path {path}`, `open_url {url}`, `open_logs`.
  - `logging.ts`: `installErrorLogging()`, `logInfo(message)`.
  - Компоненты: `AppMark({ className })`, `Kbd({ children, className })`, `ProgressBar({ value, tone?, label?, className })` (тоны `primary | success | warning | destructive | muted`), `ProgressRing({ value, size?, stroke?, className })`, `CountBadge({ value, className })`, `PageHeader({ title, description?, actions?, children? })`, `Page({ children, width?: "default" | "wide", className })`, `EmptyState({ icon, title, description?, action?, className })`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/lib/accent.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { contrast, mix, parseHex, readableOn, systemAccentVars, toHex } from "./accent"

describe("parseHex и toHex", () => {
  it("туда и обратно", () => {
    expect(parseHex("#0078D4")).toEqual({ r: 0, g: 120, b: 212 })
    expect(toHex({ r: 0, g: 120, b: 212 })).toBe("#0078d4")
  })
  it("мусор не разбирается", () => {
    expect(parseHex("blue")).toBeNull()
    expect(parseHex("#fff")).toBeNull()
  })
})

describe("контраст", () => {
  it("белый на чёрном 21:1", () => {
    expect(contrast({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 })).toBeCloseTo(21, 5)
  })
  it("смесь с белым светлеет", () => {
    expect(mix({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, 0.5)).toEqual({ r: 127.5, g: 127.5, b: 127.5 })
  })
  it("текст выбирается по контрасту", () => {
    expect(readableOn({ r: 0, g: 70, b: 140 })).toBe("#ffffff")
    expect(readableOn({ r: 255, g: 215, b: 0 })).toBe("#000000")
  })
})

describe("systemAccentVars", () => {
  it("синий Windows: светлая заливка темнее, тёмная светлее", () => {
    expect(systemAccentVars("#0078d4")).toEqual({
      "--accent-system": "#0066b4",
      "--accent-system-foreground": "#ffffff",
      "--accent-system-dark": "#66aee5",
      "--accent-system-dark-foreground": "#000000",
    })
  })
  it("неверный цвет", () => {
    expect(systemAccentVars("нет")).toBeNull()
  })
})
```

**File:** `app/src/lib/format.test.ts`

```ts
import { describe, expect, it } from "vitest"
import {
  TRACKS,
  countLabel,
  formatBytes,
  formatDate,
  formatDuration,
  formatPercent,
  formatRelative,
  formatSpeed,
  plural,
} from "./format"

const NBSP = "\u00a0"

describe("formatDuration", () => {
  it("минуты и секунды", () => expect(formatDuration(245)).toBe("4:05"))
  it("часы", () => expect(formatDuration(3725)).toBe("1:02:05"))
  it("округление", () => expect(formatDuration(59.6)).toBe("1:00"))
  it("пустое значение", () => {
    expect(formatDuration(null)).toBe("-:--")
    expect(formatDuration(Number.NaN)).toBe("-:--")
  })
})

describe("formatBytes и formatSpeed", () => {
  it("байты", () => expect(formatBytes(512)).toBe(`512${NBSP}Б`))
  it("килобайты с дробью", () => expect(formatBytes(1536)).toBe(`1,5${NBSP}КБ`))
  it("мегабайты", () => expect(formatBytes(3.4 * 1024 * 1024)).toBe(`3,4${NBSP}МБ`))
  it("крупные без дроби", () => expect(formatBytes(150 * 1024 * 1024)).toBe(`150${NBSP}МБ`))
  it("пусто", () => expect(formatBytes(undefined)).toBe("-"))
  it("скорость", () => {
    expect(formatSpeed(1.5 * 1024 * 1024)).toBe(`1,5${NBSP}МБ/с`)
    expect(formatSpeed(null)).toBe("")
  })
  it("проценты", () => {
    expect(formatPercent(0.426)).toBe("43%")
    expect(formatPercent(3)).toBe("100%")
  })
})

describe("plural", () => {
  it.each([
    [0, "треков"],
    [1, "трек"],
    [2, "трека"],
    [5, "треков"],
    [11, "треков"],
    [14, "треков"],
    [21, "трек"],
    [22, "трека"],
    [112, "треков"],
  ])("%i", (count, word) => expect(plural(count, TRACKS)).toBe(word))
  it("с числом", () => expect(countLabel(3, TRACKS)).toBe("3 трека"))
})

describe("formatRelative", () => {
  const now = new Date(2026, 9, 10, 15, 0, 0)
  const at = (year: number, month: number, day: number, hour: number, minute: number) =>
    new Date(year, month, day, hour, minute).toISOString()
  const time = (date: Date) => new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(date)

  it("только что", () => expect(formatRelative(new Date(2026, 9, 10, 14, 59, 40).toISOString(), now)).toBe("только что"))
  it("минуты", () => expect(formatRelative(at(2026, 9, 10, 14, 45), now)).toBe("15 мин назад"))
  it("часы сегодня", () => expect(formatRelative(at(2026, 9, 10, 12, 0), now)).toBe("3 ч назад"))
  it("сегодня утром", () =>
    expect(formatRelative(at(2026, 9, 10, 8, 30), now)).toBe(`сегодня, ${time(new Date(2026, 9, 10, 8, 30))}`))
  it("вчера", () =>
    expect(formatRelative(at(2026, 9, 9, 20, 15), now)).toBe(`вчера, ${time(new Date(2026, 9, 9, 20, 15))}`))
  it("давно", () => {
    const date = new Date(2026, 8, 1, 10, 0)
    expect(formatRelative(date.toISOString(), now)).toBe(formatDate(date, now))
  })
  it("прошлый год с годом", () => {
    expect(formatDate(new Date(2025, 8, 1, 10, 0), now)).toContain("2025")
  })
  it("мусор", () => {
    expect(formatRelative("nope", now)).toBe("")
    expect(formatRelative(null, now)).toBe("")
  })
})
```

**File:** `app/src/lib/url.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { extractUrls, parseInput, sourceOf } from "./url"

describe("extractUrls", () => {
  it("по строкам", () => {
    expect(extractUrls("https://youtu.be/a1\nhttps://soundcloud.com/x/y")).toEqual([
      "https://youtu.be/a1",
      "https://soundcloud.com/x/y",
    ])
  })
  it("внутри текста, без хвостовой пунктуации", () => {
    expect(extractUrls("смотри (https://www.youtube.com/watch?v=abc), круто")).toEqual([
      "https://www.youtube.com/watch?v=abc",
    ])
  })
  it("известные сайты без схемы", () => {
    expect(extractUrls("youtu.be/abc music.youtube.com/playlist?list=OLAK5uy_x")).toEqual([
      "https://youtu.be/abc",
      "https://music.youtube.com/playlist?list=OLAK5uy_x",
    ])
  })
  it("повторы убираются, порядок сохраняется", () => {
    expect(extractUrls("https://youtu.be/b youtu.be/a https://youtu.be/b")).toEqual([
      "https://youtu.be/b",
      "https://youtu.be/a",
    ])
  })
  it("обычный текст и чужие схемы", () => {
    expect(extractUrls("pink floyd animals")).toEqual([])
    expect(extractUrls("ftp://example.com/x")).toEqual([])
  })
})

describe("parseInput", () => {
  it("пусто", () => expect(parseInput("   ")).toEqual({ kind: "empty" }))
  it("ссылки", () => expect(parseInput(" https://youtu.be/a ")).toEqual({ kind: "urls", urls: ["https://youtu.be/a"] }))
  it("поиск со сжатыми пробелами", () =>
    expect(parseInput("  pink   floyd ")).toEqual({ kind: "search", query: "pink floyd" }))
})

describe("sourceOf", () => {
  it.each([
    ["https://music.youtube.com/watch?v=1", "ytmusic"],
    ["https://www.youtube.com/watch?v=1", "youtube"],
    ["https://youtu.be/1", "youtube"],
    ["https://m.soundcloud.com/a/b", "soundcloud"],
    ["https://artist.bandcamp.com/album/x", "bandcamp"],
    ["https://vk.com/audio", "vk"],
    ["https://music.yandex.ru/album/1", "yandex"],
    ["https://notyoutube.com/x", "other"],
    ["мусор", "other"],
  ])("%s", (url, source) => expect(sourceOf(url)).toBe(source))
})
```

**File:** `app/src/lib/platform.test.ts`

```ts
import { invoke } from "@tauri-apps/api/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { isTauri, openFolder, openUrl, platformInfo, systemAccent } from "./platform"

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }))

function enterTauri() {
  Object.defineProperty(window, "__TAURI_INTERNALS__", { value: {}, configurable: true })
}

afterEach(() => {
  Reflect.deleteProperty(window, "__TAURI_INTERNALS__")
})

describe("в браузере", () => {
  it("не Tauri, без Mica и системного акцента", async () => {
    expect(isTauri()).toBe(false)
    expect(await platformInfo()).toEqual({ mica: false, build: 0 })
    expect(await systemAccent()).toBeNull()
  })
  it("ссылка открывается в новой вкладке", async () => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null)
    await openUrl("https://musicbrainz.org")
    expect(opened).toHaveBeenCalledWith("https://musicbrainz.org", "_blank", "noopener,noreferrer")
    expect(invoke).not.toHaveBeenCalled()
  })
})

describe("в Tauri", () => {
  it("зовёт команды оболочки", async () => {
    enterTauri()
    vi.mocked(invoke).mockResolvedValue({ mica: true, build: 26100 })
    expect(await platformInfo()).toEqual({ mica: true, build: 26100 })
    await openFolder("C:\\Music")
    expect(invoke).toHaveBeenCalledWith("platform_info")
    expect(invoke).toHaveBeenCalledWith("open_folder", { path: "C:\\Music" })
  })
})
```

**File:** `app/src/components/common/ProgressBar.test.tsx`

```tsx
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ProgressBar } from "./ProgressBar"

describe("ProgressBar", () => {
  it("ограничивает значение и двигает полосу через transform", () => {
    render(<ProgressBar value={1.7} label="Загрузка" />)
    const bar = screen.getByRole("progressbar", { name: "Загрузка" })
    expect(bar).toHaveAttribute("aria-valuenow", "100")
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe("translateX(0%)")
  })

  it("NaN считается нулём", () => {
    render(<ProgressBar value={Number.NaN} label="Пусто" />)
    const bar = screen.getByRole("progressbar", { name: "Пусто" })
    expect(bar).toHaveAttribute("aria-valuenow", "0")
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe("translateX(-100%)")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test` (из `app\`)
Expected: FAIL: `Failed to resolve import "./accent"` и такие же ошибки для `format`, `url`, `platform`, `ProgressBar`.

- [ ] **Step 3: Утилиты**

**File:** `app/src/lib/accent.ts`

```ts
/** Цвета акцента: разбор hex, смешивание, контраст по WCAG. */

export interface Rgb {
  r: number
  g: number
  b: number
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

export function parseHex(value: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim())
  if (!match) return null
  const n = Number.parseInt(match[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`
}

/** Смесь двух цветов: weight 0 даёт a, 1 даёт b. */
export function mix(a: Rgb, b: Rgb, weight: number): Rgb {
  return { r: a.r + (b.r - a.r) * weight, g: a.g + (b.g - a.g) * weight, b: a.b + (b.b - a.b) * weight }
}

function linear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

/** Белый или чёрный текст: что контрастнее на этом фоне. */
export function readableOn(color: Rgb): "#ffffff" | "#000000" {
  return contrast(color, WHITE) >= contrast(color, BLACK) ? "#ffffff" : "#000000"
}

/**
 * Переменные CSS для системного акцента Windows. Как в Windows 11: в светлой
 * теме заливка чуть темнее акцента, в тёмной заметно светлее.
 */
export function systemAccentVars(hex: string): Record<string, string> | null {
  const base = parseHex(hex)
  if (!base) return null
  const light = mix(base, BLACK, 0.15)
  const dark = mix(base, WHITE, 0.4)
  return {
    "--accent-system": toHex(light),
    "--accent-system-foreground": readableOn(light),
    "--accent-system-dark": toHex(dark),
    "--accent-system-dark-foreground": readableOn(dark),
  }
}
```

**File:** `app/src/lib/format.ts`

```ts
/** Форматирование чисел, длительностей, размеров и дат по-русски. */

const BYTE_UNITS = ["Б", "КБ", "МБ", "ГБ", "ТБ"] as const
const NBSP = "\u00a0"

/** 245 -> "4:05", 3725 -> "1:02:05"; пустое значение -> "-:--". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "-:--"
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, "0")
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`
}

/** 1536 -> "1,5 КБ" с неразрывным пробелом; до 100 единиц одна цифра после запятой. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "-"
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1
  const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: digits }).format(value)
  return `${number}${NBSP}${BYTE_UNITS[unit]}`
}

export function formatSpeed(bytesPerSecond: number | null | undefined): string {
  if (bytesPerSecond == null || !Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return ""
  return `${formatBytes(bytesPerSecond)}/с`
}

/** Доля 0..1 в проценты: 0.426 -> "43%". */
export function formatPercent(value: number): string {
  return `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`
}

export type PluralForms = readonly [one: string, few: string, many: string]

export const TRACKS: PluralForms = ["трек", "трека", "треков"]
export const FILES: PluralForms = ["файл", "файла", "файлов"]
export const JOBS: PluralForms = ["задание", "задания", "заданий"]
export const GROUPS: PluralForms = ["группа", "группы", "групп"]

/** Форма слова для числа: 1 трек, 2 трека, 5 треков, 11 треков, 21 трек. */
export function plural(count: number, forms: PluralForms): string {
  const n = Math.abs(Math.trunc(count))
  const lastTwo = n % 100
  const last = n % 10
  if (lastTwo >= 11 && lastTwo <= 14) return forms[2]
  if (last === 1) return forms[0]
  if (last >= 2 && last <= 4) return forms[1]
  return forms[2]
}

export function countLabel(count: number, forms: PluralForms): string {
  return `${count} ${plural(count, forms)}`
}

const timeFormat = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" })

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Дата без времени: «10 окт.» в этом году, с годом для прошлых лет. */
export function formatDate(date: Date, now: Date = new Date()): string {
  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === now.getFullYear()
      ? { day: "numeric", month: "short" }
      : { day: "numeric", month: "short", year: "numeric" }
  return new Intl.DateTimeFormat("ru-RU", options).format(date)
}

/** «только что», «15 мин назад», «3 ч назад», «сегодня, 08:30», «вчера, 20:15», дата. */
export function formatRelative(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000)
  if (seconds < 45) return "только что"
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} мин назад`
  if (sameDay(date, now)) {
    return seconds < 6 * 3600 ? `${Math.floor(seconds / 3600)} ч назад` : `сегодня, ${timeFormat.format(date)}`
  }
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return `вчера, ${timeFormat.format(date)}`
  return formatDate(date, now)
}
```

**File:** `app/src/lib/url.ts`

```ts
/** Ссылки во вводе: поиск в тексте, известные сайты без схемы, определение источника. */

export type Source = "youtube" | "ytmusic" | "soundcloud" | "bandcamp" | "vk" | "yandex" | "other"

export const SOURCE_LABELS: Record<Source, string> = {
  youtube: "YouTube",
  ytmusic: "YouTube Music",
  soundcloud: "SoundCloud",
  bandcamp: "Bandcamp",
  vk: "VK",
  yandex: "Яндекс Музыка",
  other: "Другой сайт",
}

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi
const BARE_PATTERN =
  /^(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be|soundcloud\.com|[a-z0-9-]+\.bandcamp\.com)\/\S*$/i
const TAIL = /[),.;:!?\]]+$/
const HEAD = /^[(\[]+/

function normalize(raw: string): string | null {
  try {
    const url = new URL(raw.replace(TAIL, ""))
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

/** Все ссылки из текста по порядку, без повторов. Известные сайты понимаются и без https://. */
export function extractUrls(text: string): string[] {
  const found = new Set<string>()
  for (const token of text.split(/\s+/)) {
    if (!token) continue
    const explicit = token.match(URL_PATTERN)
    if (explicit) {
      for (const raw of explicit) {
        const url = normalize(raw)
        if (url) found.add(url)
      }
      continue
    }
    const bare = token.replace(HEAD, "").replace(TAIL, "")
    if (BARE_PATTERN.test(bare)) {
      const url = normalize(`https://${bare}`)
      if (url) found.add(url)
    }
  }
  return [...found]
}

export type ParsedInput = { kind: "empty" } | { kind: "urls"; urls: string[] } | { kind: "search"; query: string }

/** Что ввёл пользователь: ссылки (превью) или запрос (поиск). */
export function parseInput(text: string): ParsedInput {
  const trimmed = text.trim()
  if (!trimmed) return { kind: "empty" }
  const urls = extractUrls(trimmed)
  return urls.length ? { kind: "urls", urls } : { kind: "search", query: trimmed.replace(/\s+/g, " ") }
}

function isHost(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`)
}

export function sourceOf(url: string): Source {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return "other"
  }
  if (host === "music.youtube.com") return "ytmusic"
  if (isHost(host, "youtube.com") || host === "youtu.be" || isHost(host, "youtube-nocookie.com")) return "youtube"
  if (isHost(host, "soundcloud.com")) return "soundcloud"
  if (isHost(host, "bandcamp.com")) return "bandcamp"
  if (isHost(host, "vk.com") || isHost(host, "vk.ru")) return "vk"
  if (host === "music.yandex.ru" || host === "music.yandex.com") return "yandex"
  return "other"
}
```

**File:** `app/src/lib/platform.ts`

```ts
/**
 * Обёртки над Tauri. В браузере (разработка без оболочки, тесты) работают
 * запасные варианты, поэтому интерфейс можно проверять и без окна Tauri.
 */

import { invoke } from "@tauri-apps/api/core"
import { getCurrentWindow } from "@tauri-apps/api/window"
import { readText } from "@tauri-apps/plugin-clipboard-manager"
import { open } from "@tauri-apps/plugin-dialog"
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification"

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
}

export interface PlatformInfo {
  mica: boolean
  build: number
}

export async function platformInfo(): Promise<PlatformInfo> {
  if (!isTauri()) return { mica: false, build: 0 }
  return invoke<PlatformInfo>("platform_info")
}

/** Акцент Windows в виде #rrggbb или null. */
export async function systemAccent(): Promise<string | null> {
  if (!isTauri()) return null
  return invoke<string | null>("system_accent")
}

/** Тема окна (Mica и рамка); null значит как в системе. */
export async function setWindowTheme(theme: "light" | "dark" | null): Promise<void> {
  if (!isTauri()) return
  await getCurrentWindow().setTheme(theme)
}

export async function openFolder(path: string): Promise<void> {
  if (isTauri()) await invoke("open_folder", { path })
}

export async function revealPath(path: string): Promise<void> {
  if (isTauri()) await invoke("reveal_path", { path })
}

export async function openUrl(url: string): Promise<void> {
  if (isTauri()) await invoke("open_url", { url })
  else window.open(url, "_blank", "noopener,noreferrer")
}

export async function openLogs(): Promise<void> {
  if (isTauri()) await invoke("open_logs")
}

export async function pickFolder(title: string, defaultPath?: string): Promise<string | null> {
  if (!isTauri()) return window.prompt(title, defaultPath ?? "")?.trim() || null
  const result = await open({ directory: true, multiple: false, title, defaultPath })
  return typeof result === "string" ? result : null
}

export async function readClipboardText(): Promise<string> {
  try {
    if (isTauri()) return (await readText()) ?? ""
    return await navigator.clipboard.readText()
  } catch {
    return ""
  }
}

/** Уведомление Windows, только когда окно не в фокусе: в фокусе хватает тоста. */
export async function notifyInBackground(title: string, body: string): Promise<void> {
  if (!isTauri() || document.hasFocus()) return
  let granted = await isPermissionGranted()
  if (!granted) granted = (await requestPermission()) === "granted"
  if (granted) sendNotification({ title, body })
}

/** Поведение настольного приложения: без контекстного меню WebView вне полей ввода. */
export function installDesktopBehaviour(): void {
  if (!isTauri() || !import.meta.env.PROD) return
  document.addEventListener("contextmenu", (event) => {
    const target = event.target
    const editable =
      target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea") !== null)
    if (!editable) event.preventDefault()
  })
}
```

**File:** `app/src/lib/logging.ts`

```ts
import { error as logError, info as logToFile } from "@tauri-apps/plugin-log"
import { isTauri } from "./platform"

/** Ошибки интерфейса попадают в лог приложения рядом с логом оболочки. */
export function installErrorLogging(): void {
  if (!isTauri()) return
  window.addEventListener("error", (event) => {
    void logError(`[ui] ${event.message} (${event.filename}:${event.lineno})`)
  })
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason instanceof Error ? (event.reason.stack ?? event.reason.message) : String(event.reason)
    void logError(`[ui] необработанная ошибка: ${reason}`)
  })
}

export function logInfo(message: string): void {
  if (isTauri()) void logToFile(`[ui] ${message}`)
}
```

- [ ] **Step 4: Базовые компоненты**

**File:** `app/src/components/common/AppMark.tsx`

```tsx
import { useId } from "react"

/** Знак приложения: фиолетово-индиговый квадрат, белая пластинка, стрелка вниз. */
export function AppMark({ className }: { className?: string }) {
  const gradient = `mark-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="0.55" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gradient})`} />
      <circle cx="32" cy="32" r="20" fill="#ffffff" />
      <circle cx="32" cy="32" r="15.5" fill="none" stroke="#6d28d9" strokeOpacity="0.14" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="10.5" fill="none" stroke="#6d28d9" strokeOpacity="0.14" strokeWidth="1.5" />
      <path
        d="M32 21.5v19M24.5 33.5 32 41l7.5-7.5"
        fill="none"
        stroke="#5b21b6"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
```

**File:** `app/src/components/common/Kbd.tsx`

```tsx
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded border border-border bg-muted px-1.5 font-sans text-[11px] font-medium text-muted-foreground",
        className,
      )}
    >
      {children}
    </kbd>
  )
}
```

**File:** `app/src/components/common/ProgressBar.tsx`

```tsx
import { cn } from "@/lib/utils"

export type ProgressTone = "primary" | "success" | "warning" | "destructive" | "muted"

const TONES: Record<ProgressTone, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground/60",
}

interface ProgressBarProps {
  value: number
  tone?: ProgressTone
  label?: string
  className?: string
}

/** Тонкая полоса прогресса. Полоса сдвигается через transform, а не через ширину. */
export function ProgressBar({ value, tone = "primary", label, className }: ProgressBarProps) {
  const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={cn("h-(--progress-height) w-full overflow-hidden rounded-full bg-foreground/10", className)}
    >
      <div
        className={cn(
          "h-full w-full rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none",
          TONES[tone],
        )}
        style={{ transform: `translateX(${(clamped - 1) * 100}%)` }}
      />
    </div>
  )
}
```

**File:** `app/src/components/common/ProgressRing.tsx`

```tsx
import { cn } from "@/lib/utils"

interface ProgressRingProps {
  value: number
  size?: number
  stroke?: number
  className?: string
}

/** Кольцо прогресса для строки заголовка и карточек. */
export function ProgressRing({ value, size = 20, stroke = 2.25, className }: ProgressRingProps) {
  const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const center = size / 2
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={cn("-rotate-90", className)} aria-hidden="true">
      <circle cx={center} cy={center} r={radius} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={stroke} />
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke="var(--primary)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - clamped)}
        className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
      />
    </svg>
  )
}
```

**File:** `app/src/components/common/CountBadge.tsx`

```tsx
import { cn } from "@/lib/utils"

/** Счётчик в меню и вкладках: больше 99 показывается как 99+. */
export function CountBadge({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 px-1.5 text-caption font-semibold tabular-nums text-primary",
        className,
      )}
    >
      {value > 99 ? "99+" : value}
    </span>
  )
}
```

**File:** `app/src/components/common/PageHeader.tsx`

```tsx
import type { ReactNode } from "react"

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
  children?: ReactNode
}

/** Заголовок экрана: 28 px, пояснение, действия справа, место для вкладок снизу. */
export function PageHeader({ title, description, actions, children }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 pb-6">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-display font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-body text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  )
}
```

**File:** `app/src/components/common/Page.tsx`

```tsx
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface PageProps {
  children: ReactNode
  width?: "default" | "wide"
  className?: string
}

/** Прокручиваемая область экрана с полями и ограничением ширины. */
export function Page({ children, width = "default", className }: PageProps) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cn("mx-auto w-full px-8 pb-12 pt-7", width === "wide" ? "max-w-6xl" : "max-w-4xl", className)}>
        {children}
      </div>
    </div>
  )
}
```

**File:** `app/src/components/common/EmptyState.tsx`

```tsx
import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

/** Пустое состояние: что здесь будет и что сделать дальше. */
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center animate-rise-in", className)}>
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="text-subtitle font-semibold">{title}</p>
      {description && <p className="mt-1.5 max-w-sm text-small text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS (тема, accent, format, url, platform, ProgressBar).

Run: `pnpm build`
Expected: без ошибок типов.

- [ ] **Step 6: Commit**

```bash
git add app/src/lib app/src/components/common
git commit -m "Add formatting, URL, accent and platform helpers with base UI components" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Слой API: типы, клиент, события, кэш

**Files:**
- Create: `app/scripts/gen-api.mjs`, `scripts/gen-api.ps1`, `app/src/api/schema.d.ts` (генерируется), `app/src/api/types.ts`, `app/src/api/client.ts`, `app/src/api/backend.ts`, `app/src/api/events.ts`, `app/src/api/cache.ts`, `app/src/api/queries.ts`, `app/src/stores/connection.ts`, `app/src/test/fixtures.ts`, `app/src/test/fake-socket.ts`
- Test: `app/src/api/client.test.ts`, `app/src/api/backend.test.ts`, `app/src/api/events.test.ts`, `app/src/api/cache.test.ts`

**Interfaces:**
- Consumes: OpenAPI бэкенда с `EventPayloads` (Task 1); `isTauri` (Task 3).
- Produces:
  - `types.ts`: `DeepRequired<T>`, `Schema<K>`, алиасы `Settings`, `Job`, `JobItem`, `JobProgress`, `DecisionSummary`, `ErrorInfo`, `Health`, `EventPayloads`, `EventType`, `Notice`.
  - `client.ts`: `class ApiError extends Error { status: number; info: ErrorInfo | null }`, `errorInfo(detail)`, `errorMessage(status, detail)`, `configureApi(endpoint | null, fetchImpl?)`, `currentEndpoint()`, `api(): Client<paths>`, `call(request | () => request): Promise<DeepRequired<T>>`, `mediaUrl(path, params?)`, `fileAudioUrl(path)`, `fileCoverUrl(path)`, `previewAudioUrl(probeId, entryId)`.
  - `backend.ts`: `interface Endpoint { url; token }`, `type BackendState` (`starting` | `ready {port, pid}` | `restarting {attempt, message}` | `failed {message}`), `devEndpoint(env?)`, `fetchEndpoint(env?)`, `fetchBackendState(env?)`, `onBackendState(handler) -> Promise<UnlistenFn>`, `restartBackend()`. Имена в Rust (Task 7): команды `backend_endpoint`, `backend_status`, `restart_backend`, событие `backend://status`.
  - `events.ts`: `ServerMessage<K>`, `type SocketStatus = "idle" | "connecting" | "open" | "closed"`, `interface SocketLike`, `class EventSocket(factory?, delays?)` с `connect(endpoint)`, `disconnect()`, `on(type, listener) -> unsubscribe`, `onStatus(listener(status, previous)) -> unsubscribe`, `state`; общий экземпляр `events`.
  - `cache.ts`: `ACTIVE_JOB_STATES`, `isActiveJob(job)`, `summarizeItems(items)`, `upsertJob(list, job, activeOnly?)`, `removeJob(list, id)`, `type ItemPatch`, `patchJobItem(list, patch)`.
  - `queries.ts`: `queryClient`, `keys` (`health`, `settings`, `jobs`, `activeJobs`, `decisions`), `DeepPartial<T>`, `SettingsPatch`, `useBackendReady()`, `useHealth()`, `useSettings()`, `useUpdateSettings()`, `useActiveJobs()`, `useDecisions()`.
  - `stores/connection.ts`: `useConnection` с полями `backend`, `endpoint`, `socket`, `everConnected` и методами `setBackend`, `setEndpoint`, `setSocket`.
  - Тестовые помощники: `makeItem(overrides)`, `makeJob(overrides)`, `makeDecision(overrides)` из `@/test/fixtures`; `FakeSocket` из `@/test/fake-socket` (`FakeSocket.all`, `open()`, `send(message)`, `drop()`, `closed`, `url`).

- [ ] **Step 1: Генерация типов из OpenAPI**

**File:** `app/scripts/gen-api.mjs`

```js
// Генерирует src/api/schema.d.ts из схемы OpenAPI бэкенда.
// Python берётся из MYMUSIC_PYTHON или из backend\.venv.
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import openapiTS, { astToString } from "openapi-typescript"

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const backend = path.resolve(app, "..", "backend")
const python = process.env.MYMUSIC_PYTHON ?? path.join(backend, ".venv", "Scripts", "python.exe")
const folder = mkdtempSync(path.join(tmpdir(), "mymusic-openapi-"))
const schemaFile = path.join(folder, "openapi.json")

try {
  execFileSync(python, ["-m", "mymusic", "--openapi", schemaFile], { cwd: backend, stdio: "inherit" })
  const schema = JSON.parse(readFileSync(schemaFile, "utf8"))
  const ast = await openapiTS(schema)
  const header = "// Сгенерировано scripts/gen-api.mjs из OpenAPI бэкенда (pnpm gen:api). Не править вручную.\n\n"
  writeFileSync(path.join(app, "src", "api", "schema.d.ts"), header + astToString(ast))
  console.log("schema.d.ts обновлён")
} finally {
  rmSync(folder, { recursive: true, force: true })
}
```

**File:** `scripts/gen-api.ps1`

```powershell
# Генерация TS-типов API из схемы OpenAPI бэкенда (app/src/api/schema.d.ts).
$ErrorActionPreference = "Stop"
pnpm --dir (Join-Path $PSScriptRoot "..\app") gen:api
```

Run: `pnpm gen:api` (из `app\`)
Expected: `schema.d.ts обновлён`; в файле есть `EventPayloads: {` и `JobProgressEvent: {`.

- [ ] **Step 2: Write the failing tests**

**File:** `app/src/test/fixtures.ts`

```ts
import type { DecisionSummary, Job, JobItem } from "@/api/types"

export function makeItem(overrides: Partial<JobItem> = {}): JobItem {
  return {
    id: "i1",
    job_id: "j1",
    idx: 0,
    url: "https://youtu.be/x",
    extractor: "Youtube",
    video_id: "x",
    title: "Song",
    tags: {
      title: "Song",
      artist: "Band",
      album: null,
      albumartist: null,
      year: null,
      tracknumber: null,
      tracktotal: null,
      discnumber: null,
    },
    cover_url: null,
    duration: 200,
    state: "queued",
    stage: null,
    progress: 0,
    downloaded_bytes: null,
    total_bytes: null,
    speed: null,
    eta: null,
    file_path: null,
    final_path: null,
    organize_note: null,
    error: null,
    updated_at: "2026-10-10T12:00:00",
    ...overrides,
  }
}

export function makeJob(overrides: Partial<Job> = {}): Job {
  const items = overrides.items ?? [makeItem()]
  return {
    id: "j1",
    created_at: "2026-10-10T12:00:00",
    updated_at: "2026-10-10T12:00:00",
    source_url: "https://youtu.be/x",
    title: "Song",
    subtitle: "Band",
    thumbnail: null,
    kind: "single",
    mode: "tracks",
    options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    album: null,
    folder: "",
    state: "queued",
    organize_state: null,
    organize_summary: null,
    journal: null,
    items,
    progress: 0,
    counts: { total: items.length, done: 0, failed: 0, active: 0, queued: items.length },
    ...overrides,
  }
}

export function makeDecision(overrides: Partial<DecisionSummary> = {}): DecisionSummary {
  return {
    group_id: "g1",
    job_id: "j1",
    title: "Band - Album",
    files: ["C:\\Music\\_inbox\\a.opus"],
    created_at: "2026-10-10T12:00:00",
    thumbnail: null,
    ...overrides,
  }
}
```

**File:** `app/src/test/fake-socket.ts`

```ts
import type { SocketLike } from "@/api/events"

/** Подмена WebSocket: тест сам открывает соединение, присылает сообщения и рвёт связь. */
export class FakeSocket implements SocketLike {
  static all: FakeSocket[] = []

  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeSocket.all.push(this)
  }

  close(): void {
    this.closed = true
    this.onclose?.()
  }

  open(): void {
    this.onopen?.()
  }

  send(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) })
  }

  drop(): void {
    this.onclose?.()
  }
}
```

**File:** `app/src/api/client.test.ts`

```ts
import { afterEach, describe, expect, it, vi } from "vitest"
import { ApiError, api, call, configureApi, errorMessage, mediaUrl } from "./client"

afterEach(() => configureApi(null))

describe("errorMessage", () => {
  it("строка detail", () => expect(errorMessage(409, "занято")).toBe("занято"))
  it("ErrorInfo от загрузок", () =>
    expect(errorMessage(422, { code: "sign_in", message: "Нужен вход", action: "enable_cookies" })).toBe("Нужен вход"))
  it("ошибки валидации FastAPI", () =>
    expect(errorMessage(422, [{ msg: "field required" }, { msg: "bad value" }])).toBe("field required; bad value"))
  it("нет связи", () => expect(errorMessage(0, null)).toBe("Нет соединения с сервисом"))
  it("прочее", () => expect(errorMessage(500, null)).toBe("Ошибка сервиса (500)"))
})

describe("call", () => {
  it("возвращает данные", async () => {
    const response = new Response(null, { status: 200 })
    await expect(call(Promise.resolve({ data: { ok: true }, response }))).resolves.toEqual({ ok: true })
  })

  it("HTTP-ошибка становится ApiError с ErrorInfo", async () => {
    const response = new Response(null, { status: 422 })
    const detail = { code: "sign_in", message: "Нужен вход", action: "enable_cookies" }
    const error = await call(Promise.resolve({ error: { detail }, response })).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(422)
    expect((error as ApiError).message).toBe("Нужен вход")
    expect((error as ApiError).info?.action).toBe("enable_cookies")
  })

  it("обрыв связи даёт статус 0", async () => {
    const error = await call(() => Promise.reject(new TypeError("Failed to fetch"))).catch((caught: unknown) => caught)
    expect((error as ApiError).status).toBe(0)
  })

  it("без адреса сервиса запрос не уходит", async () => {
    await expect(call(() => api().GET("/api/health"))).rejects.toBeInstanceOf(ApiError)
  })
})

describe("configureApi", () => {
  it("ставит адрес и токен", async () => {
    const fetchMock = vi.fn(
      async (_request: Request) =>
        new Response(JSON.stringify({ version: "0.1.0", pid: 1, ytdlp: { channel: "stable" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    )
    configureApi({ url: "http://127.0.0.1:9", token: "tok" }, fetchMock)
    const health = await call(() => api().GET("/api/health"))
    expect(health.version).toBe("0.1.0")
    const request = fetchMock.mock.calls[0][0]
    expect(request.url).toBe("http://127.0.0.1:9/api/health")
    expect(request.headers.get("Authorization")).toBe("Bearer tok")
  })

  it("mediaUrl добавляет токен параметром t", () => {
    configureApi({ url: "http://127.0.0.1:9", token: "tok" })
    expect(mediaUrl("/api/files/audio", { path: "C:\\a b.mp3" })).toBe(
      "http://127.0.0.1:9/api/files/audio?path=C%3A%5Ca+b.mp3&t=tok",
    )
  })

  it("без адреса mediaUrl пуст", () => expect(mediaUrl("/api/files/audio")).toBeNull())
})
```

**File:** `app/src/api/backend.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { devEndpoint, fetchBackendState, fetchEndpoint } from "./backend"

describe("devEndpoint", () => {
  it("адрес и токен из переменных Vite", () => {
    expect(devEndpoint({ VITE_BACKEND_URL: "http://127.0.0.1:8765/", VITE_BACKEND_TOKEN: "dev" })).toEqual({
      url: "http://127.0.0.1:8765",
      token: "dev",
    })
  })
  it("без пары переменных адреса нет", () => {
    expect(devEndpoint({})).toBeNull()
    expect(devEndpoint({ VITE_BACKEND_URL: "http://127.0.0.1:1" })).toBeNull()
  })
})

describe("в браузере", () => {
  const env = { VITE_BACKEND_URL: "http://127.0.0.1:8765", VITE_BACKEND_TOKEN: "dev" }

  it("сервис готов, если адрес задан", async () => {
    expect(await fetchBackendState(env)).toEqual({ state: "ready", port: 0, pid: 0 })
    expect(await fetchEndpoint(env)).toEqual({ url: "http://127.0.0.1:8765", token: "dev" })
  })

  it("без адреса ошибка с объяснением", async () => {
    expect(await fetchBackendState({})).toMatchObject({ state: "failed" })
  })
})
```

**File:** `app/src/api/events.test.ts`

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeSocket } from "@/test/fake-socket"
import { EventSocket } from "./events"

const endpoint = { url: "http://127.0.0.1:9000", token: "a b" }

function make() {
  return new EventSocket((url) => new FakeSocket(url), [100, 200])
}

beforeEach(() => {
  FakeSocket.all = []
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("EventSocket", () => {
  it("строит адрес WebSocket с токеном", () => {
    make().connect(endpoint)
    expect(FakeSocket.all[0].url).toBe("ws://127.0.0.1:9000/ws?t=a%20b")
  })

  it("доставляет события по типу и отписывает", () => {
    const socket = make()
    const counts: number[] = []
    const stop = socket.on("decisions", (data) => counts.push(data.count))
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    FakeSocket.all[0].send({ type: "decisions", data: { count: 4 }, ts: 1 })
    FakeSocket.all[0].send({ type: "inbox", data: {}, ts: 2 })
    stop()
    FakeSocket.all[0].send({ type: "decisions", data: { count: 5 }, ts: 3 })
    expect(counts).toEqual([4])
  })

  it("переподключается с паузой и сообщает статус", () => {
    const socket = make()
    const statuses: string[] = []
    socket.onStatus((status) => statuses.push(status))
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    FakeSocket.all[0].drop()
    expect(FakeSocket.all).toHaveLength(1)
    vi.advanceTimersByTime(100)
    expect(FakeSocket.all).toHaveLength(2)
    FakeSocket.all[1].drop()
    vi.advanceTimersByTime(199)
    expect(FakeSocket.all).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(FakeSocket.all).toHaveLength(3)
    expect(statuses).toEqual(["connecting", "open", "closed", "connecting", "closed", "connecting"])
  })

  it("после disconnect не переподключается", () => {
    const socket = make()
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    socket.disconnect()
    vi.advanceTimersByTime(10_000)
    expect(FakeSocket.all).toHaveLength(1)
    expect(FakeSocket.all[0].closed).toBe(true)
    expect(socket.state).toBe("idle")
  })

  it("ошибка обработчика и мусор в сообщении не ломают доставку", () => {
    const socket = make()
    const seen: number[] = []
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    socket.on("decisions", () => {
      throw new Error("сломан")
    })
    socket.on("decisions", (data) => seen.push(data.count))
    socket.connect(endpoint)
    FakeSocket.all[0].onmessage?.({ data: "{не json" })
    FakeSocket.all[0].send({ type: "decisions", data: { count: 1 }, ts: 1 })
    expect(seen).toEqual([1])
  })
})
```

**File:** `app/src/api/cache.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeItem, makeJob } from "@/test/fixtures"
import { patchJobItem, removeJob, summarizeItems, upsertJob } from "./cache"

describe("summarizeItems", () => {
  it("считает как Job.progress и Job.counts на бэкенде", () => {
    const items = [
      makeItem({ id: "a", state: "done", progress: 1 }),
      makeItem({ id: "b", state: "downloading", progress: 0.5 }),
      makeItem({ id: "c", state: "queued" }),
      makeItem({ id: "d", state: "failed", progress: 0.2 }),
    ]
    expect(summarizeItems(items)).toEqual({
      progress: 0.425,
      counts: { total: 4, done: 1, failed: 1, active: 1, queued: 1 },
    })
  })

  it("пустое задание", () => {
    expect(summarizeItems([])).toEqual({ progress: 0, counts: { total: 0, done: 0, failed: 0, active: 0, queued: 0 } })
  })
})

describe("upsertJob", () => {
  it("без загруженного списка ничего не делает", () => {
    expect(upsertJob(undefined, makeJob())).toBeUndefined()
  })

  it("новое задание встаёт первым", () => {
    const list = [makeJob({ id: "old" })]
    expect(upsertJob(list, makeJob({ id: "new" }))?.map((job) => job.id)).toEqual(["new", "old"])
  })

  it("известное заменяется на месте, исходный список не меняется", () => {
    const list = [makeJob({ id: "a" }), makeJob({ id: "b", title: "B" })]
    const next = upsertJob(list, makeJob({ id: "b", title: "B2" }))
    expect(next?.map((job) => job.title)).toEqual(["Song", "B2"])
    expect(list[1].title).toBe("B")
  })

  it("список активных теряет завершённое и не берёт чужое завершённое", () => {
    const list = [makeJob({ id: "a", state: "running" })]
    expect(upsertJob(list, makeJob({ id: "a", state: "done" }), true)).toEqual([])
    expect(upsertJob(list, makeJob({ id: "z", state: "done" }), true)).toBe(list)
  })
})

describe("patchJobItem", () => {
  it("обновляет трек и пересчитывает прогресс задания", () => {
    const list = [makeJob({ items: [makeItem({ id: "i1", state: "downloading" }), makeItem({ id: "i2" })] })]
    const next = patchJobItem(list, { id: "i1", job_id: "j1", progress: 0.5, speed: 1000 })
    expect(next?.[0].items[0].speed).toBe(1000)
    expect(next?.[0].progress).toBe(0.25)
    expect(next?.[0].counts.active).toBe(1)
  })

  it("неизвестное задание или трек оставляют список как есть", () => {
    const list = [makeJob()]
    expect(patchJobItem(list, { id: "nope", job_id: "j1", progress: 1 })).toBe(list)
    expect(patchJobItem(list, { id: "i1", job_id: "nope", progress: 1 })).toBe(list)
    expect(patchJobItem(undefined, { id: "i1", job_id: "j1" })).toBeUndefined()
  })
})

describe("removeJob", () => {
  it("убирает по id", () => {
    expect(removeJob([makeJob({ id: "a" }), makeJob({ id: "b" })], "a")?.map((job) => job.id)).toEqual(["b"])
    expect(removeJob(undefined, "a")).toBeUndefined()
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся модули `./client`, `./backend`, `./events`, `./cache`, `@/api/types`.

- [ ] **Step 4: Типы, клиент, связь с оболочкой, события, кэш, запросы**

**File:** `app/src/api/types.ts`

```ts
import type { components } from "./schema"

/**
 * Бэкенд отдаёт ответы и события целиком: FastAPI сериализует все поля, даже
 * со значением по умолчанию, а в схеме такие поля необязательны. Поэтому типы
 * ответов и событий делаются обязательными на всю глубину.
 */
export type DeepRequired<T> = T extends (infer U)[]
  ? DeepRequired<U>[]
  : T extends object
    ? { [K in keyof T]-?: DeepRequired<T[K]> }
    : T

type Schemas = components["schemas"]

export type Schema<K extends keyof Schemas> = DeepRequired<Schemas[K]>

export type Settings = Schema<"Settings">
export type Job = Schema<"Job">
export type JobItem = Schema<"JobItem">
export type JobProgress = Schema<"JobProgressEvent">
export type DecisionSummary = Schema<"DecisionSummary">
export type ErrorInfo = Schema<"ErrorInfo">
export type Health = Schema<"Health">
export type EventPayloads = Schema<"EventPayloads">
export type EventType = keyof EventPayloads
export type Notice = EventPayloads["notice"]
```

**File:** `app/src/api/client.ts`

```ts
import createClient, { type Client, type ClientOptions } from "openapi-fetch"
import type { Endpoint } from "./backend"
import type { paths } from "./schema"
import type { DeepRequired, ErrorInfo } from "./types"

/** Ошибка запроса к бэкенду. Статус 0 значит, что сервис недоступен. */
export class ApiError extends Error {
  readonly status: number
  readonly info: ErrorInfo | null

  constructor(status: number, detail: unknown) {
    super(errorMessage(status, detail))
    this.name = "ApiError"
    this.status = status
    this.info = errorInfo(detail)
  }
}

/** Понятная ошибка загрузки (code, message, action), если бэкенд прислал её в detail. */
export function errorInfo(detail: unknown): ErrorInfo | null {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return null
  if (!("code" in detail) || !("message" in detail)) return null
  const value = detail as { code: unknown; message: unknown; action?: unknown }
  return {
    code: String(value.code),
    message: String(value.message),
    action: typeof value.action === "string" ? value.action : null,
  }
}

export function errorMessage(status: number, detail: unknown): string {
  if (typeof detail === "string" && detail) return detail
  const info = errorInfo(detail)
  if (info) return info.message
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => (item && typeof item === "object" && "msg" in item ? String((item as { msg: unknown }).msg) : ""))
      .filter(Boolean)
    if (parts.length) return parts.join("; ")
  }
  return status === 0 ? "Нет соединения с сервисом" : `Ошибка сервиса (${status})`
}

let endpoint: Endpoint | null = null
let client: Client<paths> | null = null

/** Адрес и токен бэкенда; null, пока сервис не готов. fetch подменяется в тестах. */
export function configureApi(next: Endpoint | null, fetchImpl?: ClientOptions["fetch"]): void {
  endpoint = next
  client = next
    ? createClient<paths>({ baseUrl: next.url, headers: { Authorization: `Bearer ${next.token}` }, fetch: fetchImpl })
    : null
}

export function currentEndpoint(): Endpoint | null {
  return endpoint
}

export function api(): Client<paths> {
  if (!client) throw new ApiError(0, "Сервис ещё не запущен")
  return client
}

interface FetchResult<T> {
  data?: T
  error?: unknown
  response: Response
}

/**
 * Данные ответа или ApiError: и для HTTP-ошибок, и для обрыва связи.
 * Пример: `const settings = await call(() => api().GET("/api/settings"))`.
 */
export async function call<T>(
  request: Promise<FetchResult<T>> | (() => Promise<FetchResult<T>>),
): Promise<DeepRequired<T>> {
  let result: FetchResult<T>
  try {
    result = await (typeof request === "function" ? request() : request)
  } catch (cause) {
    if (cause instanceof ApiError) throw cause
    throw new ApiError(0, null)
  }
  if (!result.response.ok) {
    const error = result.error
    const detail = error && typeof error === "object" && "detail" in error ? (error as { detail: unknown }).detail : error
    throw new ApiError(result.response.status, detail)
  }
  return result.data as DeepRequired<T>
}

/** Адрес для <img> и <audio>: заголовок им не задать, токен идёт параметром t. */
export function mediaUrl(path: string, params: Record<string, string> = {}): string | null {
  if (!endpoint) return null
  const query = new URLSearchParams({ ...params, t: endpoint.token })
  return `${endpoint.url}${path}?${query.toString()}`
}

export const fileAudioUrl = (filePath: string) => mediaUrl("/api/files/audio", { path: filePath })
export const fileCoverUrl = (filePath: string) => mediaUrl("/api/covers/file", { path: filePath })
export const previewAudioUrl = (probeId: string, entryId: string) =>
  mediaUrl(`/api/preview/${encodeURIComponent(probeId)}/${encodeURIComponent(entryId)}/audio`)
```

**File:** `app/src/api/backend.ts`

```ts
import { invoke } from "@tauri-apps/api/core"
import { type UnlistenFn, listen } from "@tauri-apps/api/event"
import { isTauri } from "@/lib/platform"

export interface Endpoint {
  url: string
  token: string
}

/** Статус бэкенда от оболочки: событие backend://status и команда backend_status. */
export type BackendState =
  | { state: "starting" }
  | { state: "ready"; port: number; pid: number }
  | { state: "restarting"; attempt: number; message: string }
  | { state: "failed"; message: string }

type Env = Record<string, string | boolean | undefined>

/** Бэкенд для работы в браузере без Tauri: VITE_BACKEND_URL и VITE_BACKEND_TOKEN. */
export function devEndpoint(env: Env = import.meta.env): Endpoint | null {
  const url = env.VITE_BACKEND_URL
  const token = env.VITE_BACKEND_TOKEN
  if (typeof url !== "string" || typeof token !== "string" || !url || !token) return null
  return { url: url.replace(/\/+$/, ""), token }
}

export async function fetchEndpoint(env: Env = import.meta.env): Promise<Endpoint | null> {
  if (!isTauri()) return devEndpoint(env)
  return invoke<Endpoint | null>("backend_endpoint")
}

export async function fetchBackendState(env: Env = import.meta.env): Promise<BackendState> {
  if (isTauri()) return invoke<BackendState>("backend_status")
  return devEndpoint(env)
    ? { state: "ready", port: 0, pid: 0 }
    : { state: "failed", message: "не задан адрес бэкенда (VITE_BACKEND_URL и VITE_BACKEND_TOKEN)" }
}

export function onBackendState(handler: (state: BackendState) => void): Promise<UnlistenFn> {
  if (!isTauri()) return Promise.resolve(() => undefined)
  return listen<BackendState>("backend://status", (event) => handler(event.payload))
}

export async function restartBackend(): Promise<void> {
  if (isTauri()) await invoke("restart_backend")
}
```

**File:** `app/src/api/events.ts`

```ts
import type { Endpoint } from "./backend"
import type { EventPayloads, EventType } from "./types"

export interface ServerMessage<K extends EventType = EventType> {
  type: K
  data: EventPayloads[K]
  ts: number
}

export type SocketStatus = "idle" | "connecting" | "open" | "closed"

/** То, что нужно от WebSocket: удобно подменять в тестах. */
export interface SocketLike {
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
  close(): void
}

type Listener = (data: unknown, message: ServerMessage) => void
type StatusListener = (status: SocketStatus, previous: SocketStatus) => void

const DEFAULT_DELAYS = [500, 1000, 2000, 4000, 8000] as const
const browserSocket = (url: string): SocketLike => new WebSocket(url) as unknown as SocketLike

/**
 * WebSocket событий бэкенда. Обрыв переподключается с нарастающей паузой,
 * подписки живут дольше соединения, их не нужно восстанавливать.
 */
export class EventSocket {
  private socket: SocketLike | null = null
  private endpoint: Endpoint | null = null
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private status: SocketStatus = "idle"
  private readonly listeners = new Map<string, Set<Listener>>()
  private readonly statusListeners = new Set<StatusListener>()
  private readonly factory: (url: string) => SocketLike
  private readonly delays: readonly number[]

  constructor(factory: (url: string) => SocketLike = browserSocket, delays: readonly number[] = DEFAULT_DELAYS) {
    this.factory = factory
    this.delays = delays
  }

  get state(): SocketStatus {
    return this.status
  }

  connect(endpoint: Endpoint): void {
    this.endpoint = endpoint
    this.attempt = 0
    this.clearTimer()
    this.dropSocket()
    this.open()
  }

  disconnect(): void {
    this.endpoint = null
    this.clearTimer()
    this.dropSocket()
    this.setStatus("idle")
  }

  on<K extends EventType>(type: K, listener: (data: EventPayloads[K], message: ServerMessage<K>) => void): () => void {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    const entry = listener as unknown as Listener
    set.add(entry)
    return () => {
      set.delete(entry)
    }
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  private open(): void {
    const endpoint = this.endpoint
    if (!endpoint) return
    const url = `${endpoint.url.replace(/^http/, "ws")}/ws?t=${encodeURIComponent(endpoint.token)}`
    const socket = this.factory(url)
    this.socket = socket
    this.setStatus("connecting")
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.attempt = 0
      this.setStatus("open")
    }
    socket.onmessage = (event) => {
      if (this.socket === socket) this.dispatch(event.data)
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = null
      this.setStatus("closed")
      this.scheduleReconnect()
    }
    // За ошибкой всегда следует close, переподключение там.
    socket.onerror = () => undefined
  }

  private dispatch(raw: unknown): void {
    if (typeof raw !== "string") return
    let message: ServerMessage
    try {
      message = JSON.parse(raw) as ServerMessage
    } catch {
      return
    }
    if (!message || typeof message.type !== "string") return
    for (const listener of this.listeners.get(message.type) ?? []) {
      try {
        listener(message.data, message)
      } catch (error) {
        console.error("обработчик события", message.type, error)
      }
    }
  }

  private scheduleReconnect(): void {
    if (!this.endpoint) return
    const delay = this.delays[Math.min(this.attempt, this.delays.length - 1)]
    this.attempt += 1
    this.timer = setTimeout(() => {
      this.timer = null
      this.open()
    }, delay)
  }

  private dropSocket(): void {
    const socket = this.socket
    this.socket = null
    if (!socket) return
    socket.onopen = null
    socket.onmessage = null
    socket.onclose = null
    socket.onerror = null
    socket.close()
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private setStatus(next: SocketStatus): void {
    if (next === this.status) return
    const previous = this.status
    this.status = next
    for (const listener of this.statusListeners) listener(next, previous)
  }
}

/** Общее соединение приложения. */
export const events = new EventSocket()
```

**File:** `app/src/api/cache.ts`

```ts
import type { Job, JobItem } from "./types"

/** Те же состояния, что у GET /api/jobs?active=true. */
export const ACTIVE_JOB_STATES: ReadonlySet<Job["state"]> = new Set<Job["state"]>(["queued", "running", "paused"])

export function isActiveJob(job: Pick<Job, "state">): boolean {
  return ACTIVE_JOB_STATES.has(job.state)
}

/** Прогресс и счётчики задания: как Job.progress и Job.counts на бэкенде. */
export function summarizeItems(items: JobItem[]): Pick<Job, "progress" | "counts"> {
  const counts = { total: items.length, done: 0, failed: 0, active: 0, queued: 0 }
  let sum = 0
  for (const item of items) {
    sum += item.progress
    if (item.state === "done") counts.done += 1
    else if (item.state === "failed") counts.failed += 1
    else if (item.state === "downloading" || item.state === "processing") counts.active += 1
    else if (item.state === "queued") counts.queued += 1
  }
  const progress = items.length ? Math.round((sum / items.length) * 10000) / 10000 : 0
  return { progress, counts }
}

/** Вставляет или заменяет задание. activeOnly: список только активных заданий. */
export function upsertJob(list: Job[] | undefined, job: Job, activeOnly = false): Job[] | undefined {
  if (!list) return list
  const index = list.findIndex((entry) => entry.id === job.id)
  if (activeOnly && !isActiveJob(job)) return index === -1 ? list : list.filter((entry) => entry.id !== job.id)
  if (index === -1) return [job, ...list]
  const next = list.slice()
  next[index] = job
  return next
}

export function removeJob(list: Job[] | undefined, id: string): Job[] | undefined {
  return list?.filter((entry) => entry.id !== id)
}

export type ItemPatch = Partial<JobItem> & Pick<JobItem, "id" | "job_id">

/** Обновляет трек внутри задания: полное состояние (job_item) или прогресс (job_progress). */
export function patchJobItem(list: Job[] | undefined, patch: ItemPatch): Job[] | undefined {
  if (!list) return list
  const jobIndex = list.findIndex((job) => job.id === patch.job_id)
  if (jobIndex === -1) return list
  const job = list[jobIndex]
  const itemIndex = job.items.findIndex((item) => item.id === patch.id)
  if (itemIndex === -1) return list
  const items = job.items.slice()
  items[itemIndex] = { ...items[itemIndex], ...patch }
  const next = list.slice()
  next[jobIndex] = { ...job, items, ...summarizeItems(items) }
  return next
}
```

**File:** `app/src/stores/connection.ts`

```ts
import { create } from "zustand"
import type { BackendState, Endpoint } from "@/api/backend"
import type { SocketStatus } from "@/api/events"

interface ConnectionState {
  backend: BackendState
  endpoint: Endpoint | null
  socket: SocketStatus
  /** WebSocket хоть раз открылся: после этого обрыв показывается баннером. */
  everConnected: boolean
  setBackend: (backend: BackendState) => void
  setEndpoint: (endpoint: Endpoint | null) => void
  setSocket: (socket: SocketStatus) => void
}

export const useConnection = create<ConnectionState>()((set) => ({
  backend: { state: "starting" },
  endpoint: null,
  socket: "idle",
  everConnected: false,
  setBackend: (backend) => set({ backend }),
  setEndpoint: (endpoint) => set({ endpoint }),
  setSocket: (socket) => set((state) => ({ socket, everConnected: state.everConnected || socket === "open" })),
}))
```

**File:** `app/src/api/queries.ts`

```ts
import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useConnection } from "@/stores/connection"
import { api, call } from "./client"
import type { Settings } from "./types"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
})

/** Ключи кэша. Списки заданий: все и только активные. */
export const keys = {
  health: ["health"] as const,
  settings: ["settings"] as const,
  jobs: ["jobs", "all"] as const,
  activeJobs: ["jobs", "active"] as const,
  decisions: ["decisions"] as const,
}

export type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T
export type SettingsPatch = DeepPartial<Settings>

/** Запросы ждут, пока оболочка сообщит адрес бэкенда. */
export function useBackendReady(): boolean {
  return useConnection((state) => state.endpoint !== null)
}

export function useHealth() {
  const ready = useBackendReady()
  return useQuery({ queryKey: keys.health, queryFn: () => call(() => api().GET("/api/health")), enabled: ready })
}

/** Настройки держатся свежими событием settings, поэтому сами не устаревают. */
export function useSettings() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => call(() => api().GET("/api/settings")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useUpdateSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (patch: SettingsPatch) => call(() => api().PUT("/api/settings", { body: patch })),
    onSuccess: (settings) => client.setQueryData(keys.settings, settings),
  })
}

export function useActiveJobs() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.activeJobs,
    queryFn: () => call(() => api().GET("/api/jobs", { params: { query: { active: true } } })),
    enabled: ready,
  })
}

export function useDecisions() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.decisions,
    queryFn: () => call(() => api().GET("/api/organize/decisions")),
    enabled: ready,
  })
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS (client, backend, events, cache и прежние).

Run: `pnpm build`
Expected: без ошибок типов (фикстуры совпадают со сгенерированной схемой).

- [ ] **Step 6: Commit**

```bash
git add app/scripts app/src/api app/src/stores app/src/test scripts/gen-api.ps1
git commit -m "Add typed API client, backend discovery, event socket and query cache helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Оболочка интерфейса: меню, заголовок, баннер, палитра

**Files:**
- Create: `app/src/stores/navigation.ts`, `app/src/hooks/useHotkeys.ts`, `app/src/hooks/useDelayedFlag.ts`, `app/src/app/appearance.ts`, `app/src/test/render.tsx`
- Create: `app/src/components/shell/NavItem.tsx`, `app/src/components/shell/Sidebar.tsx`, `app/src/components/shell/WindowControls.tsx`, `app/src/components/shell/ActivityIndicator.tsx`, `app/src/components/shell/TitleBar.tsx`, `app/src/components/shell/ConnectionBanner.tsx`, `app/src/components/shell/CommandPalette.tsx`, `app/src/components/shell/AppShell.tsx`
- Create: `app/src/features/download/DownloadPage.tsx`, `app/src/features/queue/QueuePage.tsx`, `app/src/features/organize/OrganizePage.tsx`, `app/src/features/settings/SettingsPage.tsx`
- Test: `app/src/stores/navigation.test.ts`, `app/src/hooks/useHotkeys.test.tsx`, `app/src/components/shell/Sidebar.test.tsx`, `app/src/components/shell/ConnectionBanner.test.tsx`, `app/src/components/shell/ActivityIndicator.test.tsx`, `app/src/components/shell/AppShell.test.tsx`

**Interfaces:**
- Consumes: `useActiveJobs`, `useDecisions`, `useUpdateSettings`, `keys` (Task 4); `useConnection` (Task 4); `restartBackend`, `BackendState` (Task 4); `SocketStatus` (Task 4); `openLogs`, `isTauri` (Task 3); `useTheme`, `ThemeChoice` (Task 2); базовые компоненты (Task 3).
- Produces:
  - `useNavigation` (zustand): `section: Section`, `tabs: Partial<Record<Section, string>>`, `sidebarCollapsed`, `paletteOpen`, `navigate(section, tab?)`, `setTab(section, tab)`, `setSidebarCollapsed(collapsed)`, `setPaletteOpen(open)`; `type Section = "download" | "queue" | "organize" | "settings"`.
  - `useHotkeys(map: Record<combo, handler>, enabled?)`, `matchHotkey(event, combo)`, `isEditableTarget(target)`; формат сочетания `"mod+KeyK"`, `"mod+Digit1"`, `"mod+Comma"`, `"KeyS"`, `"Enter"` (последняя часть это `KeyboardEvent.code`).
  - `useDelayedFlag(active, delayMs) -> boolean`.
  - `useChooseTheme() -> (theme) => void`, `useSidebarToggle() -> () => void` в `@/app/appearance`.
  - `bannerView(backend, socket, everConnected, slowStart) -> BannerView | null`, `activitySummary(jobs) -> { count, progress }`, `NAV_ITEMS`, `SETTINGS_ITEM`.
  - `Sidebar({ footer? })`: проп `footer` для мини-плеера плана 3b.
  - Экраны-заготовки `DownloadPage`, `QueuePage`, `OrganizePage`, `SettingsPage` (заменяются в планах 3b, 3c, 3d).
  - Тестовый помощник `renderWithProviders(ui, client?)` и `createTestClient()` из `@/test/render`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/test/render.tsx`

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import type { ReactElement } from "react"
import { ThemeProvider } from "@/app/theme"
import { TooltipProvider } from "@/components/ui/tooltip"

export function createTestClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

/** Рендер с темой, кэшем запросов и подсказками, как в приложении. */
export function renderWithProviders(ui: ReactElement, client: QueryClient = createTestClient()) {
  const result = render(
    <ThemeProvider>
      <QueryClientProvider client={client}>
        <TooltipProvider>{ui}</TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  )
  return { client, ...result }
}
```

**File:** `app/src/stores/navigation.test.ts`

```ts
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "./navigation"

const initial = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initial, true)
})

describe("useNavigation", () => {
  it("переход в раздел закрывает палитру и помнит вкладку", () => {
    useNavigation.getState().setPaletteOpen(true)
    useNavigation.getState().navigate("organize", "inbox")
    const state = useNavigation.getState()
    expect(state.section).toBe("organize")
    expect(state.tabs.organize).toBe("inbox")
    expect(state.paletteOpen).toBe(false)
  })

  it("переход без вкладки не сбрасывает выбранную раньше", () => {
    useNavigation.getState().setTab("queue", "history")
    useNavigation.getState().navigate("queue")
    expect(useNavigation.getState().tabs.queue).toBe("history")
  })
})
```

**File:** `app/src/hooks/useHotkeys.test.tsx`

```tsx
import { fireEvent, render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { isEditableTarget, matchHotkey, useHotkeys } from "./useHotkeys"

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init)

describe("matchHotkey", () => {
  it("Ctrl+K в русской раскладке", () => {
    expect(matchHotkey(key({ code: "KeyK", key: "л", ctrlKey: true }), "mod+KeyK")).toBe(true)
  })
  it("лишний или недостающий модификатор не совпадает", () => {
    expect(matchHotkey(key({ code: "KeyK", ctrlKey: true, shiftKey: true }), "mod+KeyK")).toBe(false)
    expect(matchHotkey(key({ code: "KeyK" }), "mod+KeyK")).toBe(false)
  })
  it("простая клавиша", () => {
    expect(matchHotkey(key({ code: "KeyS", key: "ы" }), "KeyS")).toBe(true)
  })
})

describe("isEditableTarget", () => {
  it("поля ввода, но не флажки и кнопки", () => {
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true)
    expect(isEditableTarget(Object.assign(document.createElement("input"), { type: "text" }))).toBe(true)
    expect(isEditableTarget(Object.assign(document.createElement("input"), { type: "checkbox" }))).toBe(false)
    expect(isEditableTarget(document.createElement("button"))).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })
})

function Harness({ onSave, onPalette }: { onSave: () => void; onPalette: () => void }) {
  useHotkeys({ KeyS: onSave, "mod+KeyK": onPalette })
  return <input aria-label="поле" />
}

describe("useHotkeys", () => {
  it("буквы в поле ввода отдаются тексту, Ctrl-сочетания работают везде", () => {
    const onSave = vi.fn()
    const onPalette = vi.fn()
    const { getByLabelText } = render(<Harness onSave={onSave} onPalette={onPalette} />)
    const input = getByLabelText("поле")
    fireEvent.keyDown(input, { code: "KeyS", key: "s" })
    fireEvent.keyDown(input, { code: "KeyK", key: "k", ctrlKey: true })
    expect(onSave).not.toHaveBeenCalled()
    expect(onPalette).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { code: "KeyS", key: "s" })
    expect(onSave).toHaveBeenCalledTimes(1)
  })
})
```

**File:** `app/src/components/shell/Sidebar.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"
import { makeDecision, makeJob } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { Sidebar } from "./Sidebar"

const initial = useNavigation.getState()

function renderSidebar() {
  const client = createTestClient()
  client.setQueryData(keys.activeJobs, [makeJob({ id: "a", state: "running" }), makeJob({ id: "b", state: "queued" })])
  client.setQueryData(keys.decisions, [
    makeDecision({ group_id: "g1" }),
    makeDecision({ group_id: "g2" }),
    makeDecision({ group_id: "g3" }),
  ])
  return renderWithProviders(<Sidebar />, client)
}

beforeEach(() => {
  useNavigation.setState(initial, true)
})

describe("Sidebar", () => {
  it("показывает счётчики очереди и решений", () => {
    renderSidebar()
    expect(screen.getByRole("button", { name: "Очередь: 2" })).toHaveTextContent("2")
    expect(screen.getByRole("button", { name: "Организация: 3" })).toHaveTextContent("3")
  })

  it("переключает раздел и отмечает текущий", async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole("button", { name: "Организация: 3" }))
    expect(useNavigation.getState().section).toBe("organize")
    expect(screen.getByRole("button", { name: "Организация: 3" })).toHaveAttribute("aria-current", "page")
  })

  it("свёрнутое меню прячет подписи, но не имена кнопок", () => {
    useNavigation.setState({ sidebarCollapsed: true })
    renderSidebar()
    expect(screen.queryByText("Загрузка")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Загрузка" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Очередь: 2" })).toBeInTheDocument()
  })
})
```

**File:** `app/src/components/shell/ConnectionBanner.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { useConnection } from "@/stores/connection"
import { renderWithProviders } from "@/test/render"
import { ConnectionBanner, bannerView } from "./ConnectionBanner"

const ready = { state: "ready", port: 1, pid: 1 } as const
const initial = useConnection.getState()

beforeEach(() => {
  useConnection.setState(initial, true)
})

describe("bannerView", () => {
  it("сбой запуска: ошибка с действиями", () => {
    expect(bannerView({ state: "failed", message: "код 1" }, "idle", false, false)).toEqual({
      tone: "error",
      message: "Сервис не запускается: код 1",
      actions: true,
    })
  })
  it("перезапуск после падения", () => {
    expect(bannerView({ state: "restarting", attempt: 1, message: "упал" }, "closed", true, false)?.message).toBe(
      "Соединение потеряно, перезапускаю сервис...",
    )
  })
  it("первый запуск молчит, пока не затянулся", () => {
    expect(bannerView({ state: "starting" }, "idle", false, false)).toBeNull()
    expect(bannerView({ state: "starting" }, "idle", false, true)?.tone).toBe("info")
  })
  it("обрыв WebSocket при живом сервисе", () => {
    expect(bannerView(ready, "connecting", true, false)?.message).toBe("Соединение потеряно, переподключаюсь...")
    expect(bannerView(ready, "connecting", false, false)).toBeNull()
    expect(bannerView(ready, "open", true, false)).toBeNull()
  })
})

describe("ConnectionBanner", () => {
  it("при сбое предлагает логи и перезапуск", () => {
    useConnection.setState({ backend: { state: "failed", message: "нет python" } })
    renderWithProviders(<ConnectionBanner />)
    expect(screen.getByRole("alert")).toHaveTextContent("нет python")
    expect(screen.getByRole("button", { name: "Открыть логи" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Перезапустить" })).toBeInTheDocument()
  })

  it("в норме ничего не показывает", () => {
    useConnection.setState({ backend: ready, socket: "open", everConnected: true })
    const { container } = renderWithProviders(<ConnectionBanner />)
    expect(container).toBeEmptyDOMElement()
  })
})
```

**File:** `app/src/components/shell/ActivityIndicator.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { makeJob } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { ActivityIndicator, activitySummary } from "./ActivityIndicator"

describe("activitySummary", () => {
  it("средний прогресс активных заданий", () => {
    expect(activitySummary([makeJob({ progress: 0.2 }), makeJob({ id: "b", progress: 0.8 })])).toEqual({
      count: 2,
      progress: 0.5,
    })
    expect(activitySummary([])).toEqual({ count: 0, progress: 0 })
  })
})

describe("ActivityIndicator", () => {
  it("показывает число заданий и процент", () => {
    const client = createTestClient()
    client.setQueryData(keys.activeJobs, [
      makeJob({ id: "a", state: "running", progress: 0.2 }),
      makeJob({ id: "b", state: "queued", progress: 0.8 }),
    ])
    renderWithProviders(<ActivityIndicator />, client)
    expect(screen.getByRole("button", { name: "Загрузки: 2 задания, 50%" })).toBeInTheDocument()
  })

  it("без активных заданий скрыт", () => {
    const { container } = renderWithProviders(<ActivityIndicator />)
    expect(container).toBeEmptyDOMElement()
  })
})
```

**File:** `app/src/components/shell/AppShell.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { AppShell } from "./AppShell"

const initial = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initial, true)
})

describe("AppShell", () => {
  it("открывается на загрузке и переключает разделы из меню", async () => {
    renderWithProviders(<AppShell />)
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Очередь" }))
    expect(screen.getByRole("heading", { name: "Очередь" })).toBeInTheDocument()
  })

  it("кнопка в заголовке открывает палитру команд", async () => {
    renderWithProviders(<AppShell />)
    await userEvent.click(screen.getByRole("button", { name: /Поиск и команды/ }))
    expect(useNavigation.getState().paletteOpen).toBe(true)
    expect(await screen.findByPlaceholderText("Раздел или команда...")).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./navigation`, `./useHotkeys`, `./Sidebar`, `./ConnectionBanner`, `./ActivityIndicator`, `./AppShell`.

- [ ] **Step 3: Навигация, клавиши, оформление**

**File:** `app/src/stores/navigation.ts`

```ts
import { create } from "zustand"

export type Section = "download" | "queue" | "organize" | "settings"

interface NavigationState {
  section: Section
  /** Вкладка внутри раздела: очередь, организация и настройки помнят свою. */
  tabs: Partial<Record<Section, string>>
  sidebarCollapsed: boolean
  paletteOpen: boolean
  navigate: (section: Section, tab?: string) => void
  setTab: (section: Section, tab: string) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setPaletteOpen: (open: boolean) => void
}

export const useNavigation = create<NavigationState>()((set) => ({
  section: "download",
  tabs: {},
  sidebarCollapsed: false,
  paletteOpen: false,
  navigate: (section, tab) =>
    set((state) => ({ section, paletteOpen: false, tabs: tab ? { ...state.tabs, [section]: tab } : state.tabs })),
  setTab: (section, tab) => set((state) => ({ tabs: { ...state.tabs, [section]: tab } })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
}))
```

**File:** `app/src/hooks/useHotkeys.ts`

```ts
import { useEffect, useLayoutEffect, useRef } from "react"

const NON_TEXT_INPUTS = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"])

/** Поле ввода: там буквы, пробел и Enter принадлежат тексту. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type)
  return false
}

/**
 * Сочетание вида "mod+KeyK": mod это Ctrl, shift и alt по желанию, последней
 * идёт KeyboardEvent.code. Код не зависит от раскладки: Ctrl+K работает и в русской.
 */
export function matchHotkey(event: KeyboardEvent, combo: string): boolean {
  const parts = combo.split("+")
  const code = parts.pop()
  return (
    event.code === code &&
    event.ctrlKey === parts.includes("mod") &&
    event.shiftKey === parts.includes("shift") &&
    event.altKey === parts.includes("alt") &&
    !event.metaKey
  )
}

export type HotkeyMap = Record<string, (event: KeyboardEvent) => void>

/**
 * Клавиши окна. Сочетания с Ctrl работают и в полях ввода, простые клавиши
 * там отдаются тексту. Обработчики берутся свежие на каждое нажатие.
 */
export function useHotkeys(map: HotkeyMap, enabled = true): void {
  const latest = useRef(map)
  useLayoutEffect(() => {
    latest.current = map
  })
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      for (const [combo, action] of Object.entries(latest.current)) {
        if (!matchHotkey(event, combo)) continue
        if (!combo.startsWith("mod+") && isEditableTarget(event.target)) return
        event.preventDefault()
        action(event)
        return
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled])
}
```

**File:** `app/src/hooks/useDelayedFlag.ts`

```ts
import { useEffect, useState } from "react"

/** true, только если active держится дольше delay: короткие состояния не мигают на экране. */
export function useDelayedFlag(active: boolean, delay: number): boolean {
  const [elapsed, setElapsed] = useState(false)
  useEffect(() => {
    setElapsed(false)
    if (!active) return
    const timer = setTimeout(() => setElapsed(true), delay)
    return () => clearTimeout(timer)
  }, [active, delay])
  return active && elapsed
}
```

**File:** `app/src/app/appearance.ts`

```ts
import { useCallback } from "react"
import { useUpdateSettings } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"
import { type ThemeChoice, useTheme } from "./theme"

/** Тема меняется сразу и сохраняется в настройках бэкенда. */
export function useChooseTheme(): (theme: ThemeChoice) => void {
  const { setTheme } = useTheme()
  const { mutate } = useUpdateSettings()
  return useCallback(
    (theme: ThemeChoice) => {
      setTheme(theme)
      mutate({ appearance: { theme } })
    },
    [setTheme, mutate],
  )
}

/** Свернуть или развернуть боковое меню и запомнить выбор. */
export function useSidebarToggle(): () => void {
  const { mutate } = useUpdateSettings()
  return useCallback(() => {
    const next = !useNavigation.getState().sidebarCollapsed
    useNavigation.getState().setSidebarCollapsed(next)
    mutate({ appearance: { sidebar_collapsed: next } })
  }, [mutate])
}
```

- [ ] **Step 4: Компоненты оболочки**

**File:** `app/src/components/shell/NavItem.tsx`

```tsx
import type { LucideIcon } from "lucide-react"
import { CountBadge } from "@/components/common/CountBadge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

interface NavItemProps {
  label: string
  icon: LucideIcon
  collapsed: boolean
  onClick: () => void
  active?: boolean
  badge?: number
  shortcut?: string
}

/** Пункт бокового меню в стиле NavigationView: полоска акцента у выбранного. */
export function NavItem({ label, icon: Icon, collapsed, onClick, active = false, badge = 0, shortcut }: NavItemProps) {
  const name = badge > 0 ? `${label}: ${badge}` : collapsed ? label : undefined
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={name}
      className={cn(
        "relative flex h-9 w-full shrink-0 items-center gap-3 rounded-md px-3 text-left text-body transition-colors duration-120",
        "text-foreground/80 hover:bg-accent hover:text-foreground",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active && "bg-accent font-medium text-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary transition-transform duration-180 ease-emphasized motion-reduce:transition-none",
          active ? "scale-y-100" : "scale-y-0",
        )}
      />
      <span className="relative flex shrink-0">
        <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        {collapsed && badge > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 size-2 rounded-full bg-primary" />
        )}
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!collapsed && badge > 0 && <CountBadge value={badge} />}
    </button>
  )
  if (!collapsed) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">
        {label}
        {shortcut && <span className="ml-2 opacity-70">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}
```

**File:** `app/src/components/shell/Sidebar.tsx`

```tsx
import {
  ArrowDownToLine,
  FolderTree,
  ListMusic,
  type LucideIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react"
import type { ReactNode } from "react"
import { useActiveJobs, useDecisions } from "@/api/queries"
import { useSidebarToggle } from "@/app/appearance"
import { cn } from "@/lib/utils"
import { type Section, useNavigation } from "@/stores/navigation"
import { NavItem } from "./NavItem"

export interface NavEntry {
  section: Section
  label: string
  icon: LucideIcon
  shortcut: string
}

export const NAV_ITEMS: readonly NavEntry[] = [
  { section: "download", label: "Загрузка", icon: ArrowDownToLine, shortcut: "Ctrl+1" },
  { section: "queue", label: "Очередь", icon: ListMusic, shortcut: "Ctrl+2" },
  { section: "organize", label: "Организация", icon: FolderTree, shortcut: "Ctrl+3" },
]

export const SETTINGS_ITEM: NavEntry = { section: "settings", label: "Настройки", icon: Settings, shortcut: "Ctrl+," }

/** Боковое меню 232 px, свёрнутое 64 px. Внизу мини-плеер (план 3b), настройки, сворачивание. */
export function Sidebar({ footer }: { footer?: ReactNode }) {
  const section = useNavigation((state) => state.section)
  const navigate = useNavigation((state) => state.navigate)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  const toggle = useSidebarToggle()
  const activeJobs = useActiveJobs().data?.length ?? 0
  const decisions = useDecisions().data?.length ?? 0
  const badges: Partial<Record<Section, number>> = { queue: activeJobs, organize: decisions }

  const item = (entry: NavEntry) => (
    <NavItem
      key={entry.section}
      label={entry.label}
      icon={entry.icon}
      shortcut={entry.shortcut}
      collapsed={collapsed}
      active={section === entry.section}
      badge={badges[entry.section] ?? 0}
      onClick={() => navigate(entry.section)}
    />
  )

  return (
    <nav
      aria-label="Разделы"
      className={cn(
        "flex shrink-0 flex-col gap-0.5 overflow-hidden px-2 pb-2 pt-1 transition-[width] duration-180 ease-emphasized motion-reduce:transition-none",
        collapsed ? "w-(--sidebar-width-collapsed)" : "w-(--sidebar-width)",
      )}
    >
      {NAV_ITEMS.map(item)}
      <div className="min-h-4 flex-1" />
      {footer}
      {item(SETTINGS_ITEM)}
      <NavItem
        label={collapsed ? "Развернуть меню" : "Свернуть меню"}
        icon={collapsed ? PanelLeftOpen : PanelLeftClose}
        collapsed={collapsed}
        onClick={toggle}
      />
    </nav>
  )
}
```

**File:** `app/src/components/shell/WindowControls.tsx`

```tsx
import { getCurrentWindow } from "@tauri-apps/api/window"
import { useEffect, useState } from "react"
import { isTauri } from "@/lib/platform"
import { cn } from "@/lib/utils"

/** Глифы Segoe Fluent Icons; в Windows 10 те же коды у Segoe MDL2 Assets. */
const GLYPH = { minimize: "", maximize: "", restore: "", close: "" } as const

/** Кнопки окна в стиле Windows 11: 46x40, закрытие краснеет. Вне Tauri не рисуются. */
export function WindowControls() {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!isTauri()) return
    const appWindow = getCurrentWindow()
    let disposed = false
    let unlisten: (() => void) | undefined
    const sync = () => {
      void appWindow.isMaximized().then((value) => {
        if (!disposed) setMaximized(value)
      })
    }
    sync()
    void appWindow.onResized(sync).then((stop) => {
      if (disposed) stop()
      else unlisten = stop
    })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  if (!isTauri()) return null
  const appWindow = getCurrentWindow()
  return (
    <div className="flex h-full self-stretch">
      <ChromeButton label="Свернуть" glyph={GLYPH.minimize} onClick={() => void appWindow.minimize()} />
      <ChromeButton
        label={maximized ? "Восстановить" : "Развернуть"}
        glyph={maximized ? GLYPH.restore : GLYPH.maximize}
        onClick={() => void appWindow.toggleMaximize()}
      />
      <ChromeButton label="Закрыть" glyph={GLYPH.close} danger onClick={() => void appWindow.close()} />
    </div>
  )
}

interface ChromeButtonProps {
  label: string
  glyph: string
  danger?: boolean
  onClick: () => void
}

function ChromeButton({ label, glyph, danger = false, onClick }: ChromeButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        "flex h-full w-[46px] items-center justify-center font-chrome text-[10px] text-foreground/90 transition-colors duration-120",
        danger
          ? "hover:bg-[#c42b1c] hover:text-white active:bg-[#c42b1c]/90 active:text-white/80"
          : "hover:bg-foreground/6 active:bg-foreground/4",
      )}
    >
      {glyph}
    </button>
  )
}
```

**File:** `app/src/components/shell/ActivityIndicator.tsx`

```tsx
import { useState } from "react"
import { useActiveJobs } from "@/api/queries"
import type { Job } from "@/api/types"
import { ProgressBar } from "@/components/common/ProgressBar"
import { ProgressRing } from "@/components/common/ProgressRing"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { JOBS, countLabel, formatPercent } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"

export function activitySummary(jobs: readonly Job[]): { count: number; progress: number } {
  if (!jobs.length) return { count: 0, progress: 0 }
  return { count: jobs.length, progress: jobs.reduce((sum, job) => sum + job.progress, 0) / jobs.length }
}

/** Кольцо активных загрузок в строке заголовка; по клику список с прогрессом. */
export function ActivityIndicator() {
  const jobs = useActiveJobs().data ?? []
  const navigate = useNavigation((state) => state.navigate)
  const [open, setOpen] = useState(false)
  const { count, progress } = activitySummary(jobs)
  if (count === 0) return null
  const percent = formatPercent(progress)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Загрузки: ${countLabel(count, JOBS)}, ${percent}`}
              className="relative flex size-8 items-center justify-center rounded-md text-foreground/85 transition-colors duration-120 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ProgressRing value={progress} size={22} />
              <span className="absolute text-[10px] font-semibold tabular-nums">{count}</span>
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Загрузки: {percent}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" sideOffset={6} className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <span className="text-body font-medium">Загрузки</span>
          <span className="text-caption text-muted-foreground">{countLabel(count, JOBS)}</span>
        </div>
        <ul className="max-h-72 overflow-y-auto py-1">
          {jobs.slice(0, 8).map((job) => (
            <li key={job.id} className="px-3.5 py-2">
              <div className="flex items-baseline gap-2">
                <span className="min-w-0 flex-1 truncate text-small font-medium">{job.title}</span>
                <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                  {formatPercent(job.progress)}
                </span>
              </div>
              <ProgressBar
                value={job.progress}
                label={job.title}
                tone={job.state === "paused" ? "muted" : "primary"}
                className="mt-1.5"
              />
            </li>
          ))}
        </ul>
        <div className="border-t p-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setOpen(false)
              navigate("queue")
            }}
          >
            Открыть очередь
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
```

**File:** `app/src/components/shell/TitleBar.tsx`

```tsx
import { Search } from "lucide-react"
import { AppMark } from "@/components/common/AppMark"
import { Kbd } from "@/components/common/Kbd"
import { useNavigation } from "@/stores/navigation"
import { ActivityIndicator } from "./ActivityIndicator"
import { WindowControls } from "./WindowControls"

/**
 * Строка заголовка 40 px: знак, палитра команд, загрузки, кнопки окна.
 * Пустые места с data-tauri-drag-region тянут окно, двойной клик разворачивает.
 */
export function TitleBar() {
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  return (
    <header data-tauri-drag-region className="flex h-(--titlebar-height) shrink-0 select-none items-center">
      <div data-tauri-drag-region className="flex shrink-0 items-center gap-2.5 pl-4 pr-6">
        <AppMark className="pointer-events-none size-[18px]" />
        <span className="pointer-events-none text-small font-semibold tracking-tight text-foreground/90">My Music</span>
      </div>
      <div data-tauri-drag-region className="flex min-w-0 flex-1 justify-center px-4">
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          className="flex h-7 w-full max-w-[420px] items-center gap-2 rounded-md border border-border bg-foreground/4 px-2.5 text-small text-muted-foreground transition-colors duration-120 hover:bg-foreground/7 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Search className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">Поиск и команды</span>
          <Kbd>Ctrl K</Kbd>
        </button>
      </div>
      <div className="flex h-full items-center gap-1">
        <ActivityIndicator />
        <WindowControls />
      </div>
    </header>
  )
}
```

**File:** `app/src/components/shell/ConnectionBanner.tsx`

```tsx
import { FileText, LoaderCircle, OctagonAlert, RotateCw } from "lucide-react"
import { useState } from "react"
import { type BackendState, restartBackend } from "@/api/backend"
import type { SocketStatus } from "@/api/events"
import { Button } from "@/components/ui/button"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { openLogs } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { useConnection } from "@/stores/connection"

export interface BannerView {
  tone: "info" | "warning" | "error"
  message: string
  actions: boolean
}

/** Что показать над контентом при проблемах со связью; null, если всё в порядке. */
export function bannerView(
  backend: BackendState,
  socket: SocketStatus,
  everConnected: boolean,
  slowStart: boolean,
): BannerView | null {
  switch (backend.state) {
    case "failed":
      return { tone: "error", message: `Сервис не запускается: ${backend.message}`, actions: true }
    case "restarting":
      return { tone: "warning", message: "Соединение потеряно, перезапускаю сервис...", actions: false }
    case "starting":
      if (everConnected) return { tone: "warning", message: "Перезапускаю сервис...", actions: false }
      return slowStart ? { tone: "info", message: "Запускаю сервис...", actions: false } : null
    case "ready":
      return everConnected && socket !== "open"
        ? { tone: "warning", message: "Соединение потеряно, переподключаюсь...", actions: false }
        : null
  }
}

const TONES: Record<BannerView["tone"], string> = {
  info: "border-border bg-info/10",
  warning: "border-warning/30 bg-warning/12",
  error: "border-destructive/30 bg-destructive/12",
}

export function ConnectionBanner() {
  const backend = useConnection((state) => state.backend)
  const socket = useConnection((state) => state.socket)
  const everConnected = useConnection((state) => state.everConnected)
  const slowStart = useDelayedFlag(backend.state === "starting", 1500)
  const [restarting, setRestarting] = useState(false)
  const view = bannerView(backend, socket, everConnected, slowStart)
  if (!view) return null

  const restart = async () => {
    setRestarting(true)
    try {
      await restartBackend()
    } finally {
      setRestarting(false)
    }
  }

  const error = view.tone === "error"
  const Icon = error ? OctagonAlert : LoaderCircle
  return (
    <div
      role={error ? "alert" : "status"}
      className={cn("flex items-center gap-3 border-b px-5 py-2 text-small animate-rise-in", TONES[view.tone])}
    >
      <Icon
        className={cn(
          "size-4 shrink-0",
          error ? "text-destructive" : "animate-spin text-muted-foreground motion-reduce:animate-none",
        )}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">{view.message}</span>
      {view.actions && (
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={() => void openLogs()}>
            <FileText />
            Открыть логи
          </Button>
          <Button size="sm" disabled={restarting} onClick={() => void restart()}>
            <RotateCw />
            Перезапустить
          </Button>
        </div>
      )}
    </div>
  )
}
```

**File:** `app/src/components/shell/CommandPalette.tsx`

```tsx
import { Monitor, Moon, PanelLeft, Sun } from "lucide-react"
import { useChooseTheme, useSidebarToggle } from "@/app/appearance"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command"
import { useNavigation } from "@/stores/navigation"
import { NAV_ITEMS, SETTINGS_ITEM } from "./Sidebar"

/** Палитра команд (Ctrl+K): разделы и быстрые действия. Следующие планы добавляют свои группы. */
export function CommandPalette() {
  const open = useNavigation((state) => state.paletteOpen)
  const setOpen = useNavigation((state) => state.setPaletteOpen)
  const navigate = useNavigation((state) => state.navigate)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  const chooseTheme = useChooseTheme()
  const toggleSidebar = useSidebarToggle()

  const run = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  const sidebarLabel = collapsed ? "Развернуть меню" : "Свернуть меню"

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Палитра команд"
      description="Переход по разделам и быстрые действия"
    >
      <CommandInput placeholder="Раздел или команда..." />
      <CommandList>
        <CommandEmpty>Ничего не найдено</CommandEmpty>
        <CommandGroup heading="Разделы">
          {[...NAV_ITEMS, SETTINGS_ITEM].map(({ section, label, icon: Icon, shortcut }) => (
            <CommandItem key={section} value={label} onSelect={run(() => navigate(section))}>
              <Icon strokeWidth={1.75} />
              {label}
              <CommandShortcut>{shortcut}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Оформление">
          <CommandItem value="Тема как в системе" onSelect={run(() => chooseTheme("system"))}>
            <Monitor strokeWidth={1.75} />
            Тема как в системе
          </CommandItem>
          <CommandItem value="Светлая тема" onSelect={run(() => chooseTheme("light"))}>
            <Sun strokeWidth={1.75} />
            Светлая тема
          </CommandItem>
          <CommandItem value="Тёмная тема" onSelect={run(() => chooseTheme("dark"))}>
            <Moon strokeWidth={1.75} />
            Тёмная тема
          </CommandItem>
          <CommandItem value={sidebarLabel} onSelect={run(toggleSidebar)}>
            <PanelLeft strokeWidth={1.75} />
            {sidebarLabel}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
```

**File:** `app/src/components/shell/AppShell.tsx`

```tsx
import type { ComponentType } from "react"
import { DownloadPage } from "@/features/download/DownloadPage"
import { OrganizePage } from "@/features/organize/OrganizePage"
import { QueuePage } from "@/features/queue/QueuePage"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { type Section, useNavigation } from "@/stores/navigation"
import { CommandPalette } from "./CommandPalette"
import { ConnectionBanner } from "./ConnectionBanner"
import { Sidebar } from "./Sidebar"
import { TitleBar } from "./TitleBar"

const PAGES: Record<Section, ComponentType> = {
  download: DownloadPage,
  queue: QueuePage,
  organize: OrganizePage,
  settings: SettingsPage,
}

/** Окно: строка заголовка, боковое меню и контент на слое со скруглённым углом, как NavigationView. */
export function AppShell() {
  const section = useNavigation((state) => state.section)
  const Page = PAGES[section]
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-xl border-l border-t border-border bg-layer">
          <ConnectionBanner />
          <div key={section} className="min-h-0 flex-1 animate-page-in">
            <Page />
          </div>
        </main>
      </div>
      <CommandPalette />
    </div>
  )
}
```

- [ ] **Step 5: Экраны-заготовки**

**File:** `app/src/features/download/DownloadPage.tsx`

```tsx
import { ArrowDownToLine } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function DownloadPage() {
  return (
    <Page>
      <PageHeader
        title="Загрузка"
        description="Вставьте ссылку или найдите трек: превью, формат и аккуратный файл в библиотеке."
      />
      <EmptyState icon={ArrowDownToLine} title="Здесь появится поле ссылки и поиск" />
    </Page>
  )
}
```

**File:** `app/src/features/queue/QueuePage.tsx`

```tsx
import { ListMusic } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function QueuePage() {
  return (
    <Page>
      <PageHeader title="Очередь" description="Активные загрузки и история скачанного." />
      <EmptyState icon={ListMusic} title="Очередь пуста" />
    </Page>
  )
}
```

**File:** `app/src/features/organize/OrganizePage.tsx`

```tsx
import { FolderTree } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function OrganizePage() {
  return (
    <Page width="wide">
      <PageHeader
        title="Организация"
        description="Спорные релизы, входящие, разбор папок и журнал с откатом."
      />
      <EmptyState icon={FolderTree} title="Пока нечего решать" />
    </Page>
  )
}
```

**File:** `app/src/features/settings/SettingsPage.tsx`

```tsx
import { Settings } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function SettingsPage() {
  return (
    <Page>
      <PageHeader
        title="Настройки"
        description="Библиотека, загрузка, организация, ключи, инструменты и оформление."
      />
      <EmptyState icon={Settings} title="Разделы настроек появятся здесь" />
    </Page>
  )
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS (навигация, клавиши, меню, баннер, индикатор, оболочка и прежние).

Run: `pnpm build`
Expected: без ошибок.

- [ ] **Step 7: Commit**

```bash
git add app/src
git commit -m "Add app shell: title bar, sidebar with counters, connection banner, activity indicator, command palette" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Сборка приложения: связь с бэкендом, события, оформление

**Files:**
- Create: `app/src/app/useBackendConnection.ts`, `app/src/app/useEventSync.ts`, `app/src/app/notices.ts`, `app/src/app/ThemeSync.tsx`, `app/src/app/useGlobalHotkeys.ts`, `.claude/launch.json`
- Modify: `app/src/app/App.tsx` (целиком), `app/src/main.tsx` (целиком), `.gitignore` (строка `.dev-data/`)
- Test: `app/src/app/useBackendConnection.test.tsx`, `app/src/app/useEventSync.test.tsx`, `app/src/app/App.test.tsx`

**Interfaces:**
- Consumes: всё из Task 2-5.
- Produces:
  - `useBackendConnection(deps?: ConnectionDeps)`: `ConnectionDeps { fetchBackendState, fetchEndpoint, onBackendState, socket: EventSocket, invalidate }`. Готовность: адрес в `configureApi` и `useConnection.endpoint`, WebSocket подключён, кэш перечитан. Иной статус: WebSocket отключён, адрес сброшен. Тот же адрес повторно не переподключает.
  - `useEventSync(socket?)`: события `settings`, `job`, `job_item`, `job_progress`, `job_removed`, `decisions`, `notice` обновляют кэш и показывают тосты.
  - `showNotice(notice, navigate)`.
  - `ThemeSync`: тема, тема окна, акцент (`data-accent`), Mica (`data-mica`), свёрнутое меню из настроек.
  - `useGlobalHotkeys()`: Ctrl+K, Ctrl+1..3, Ctrl+,.
  - Конфигурации предпросмотра `backend-dev` (порт 8765, токен `devtoken`, данные в `.dev-data`) и `app-dev` (порт 1420).

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/app/useBackendConnection.test.tsx`

```tsx
import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { BackendState, Endpoint } from "@/api/backend"
import { configureApi, currentEndpoint } from "@/api/client"
import { EventSocket } from "@/api/events"
import { useConnection } from "@/stores/connection"
import { FakeSocket } from "@/test/fake-socket"
import { type ConnectionDeps, useBackendConnection } from "./useBackendConnection"

const initial = useConnection.getState()

interface Options {
  endpoints: Endpoint[]
  first?: () => Promise<BackendState>
}

function setup({ endpoints, first = async () => ({ state: "starting" }) }: Options) {
  let handler: (state: BackendState) => void = () => undefined
  const queue = [...endpoints]
  const deps: ConnectionDeps = {
    fetchBackendState: first,
    fetchEndpoint: async () => queue.shift() ?? null,
    onBackendState: async (next) => {
      handler = next
      return () => undefined
    },
    socket: new EventSocket((url) => new FakeSocket(url), [100]),
    invalidate: vi.fn(),
  }
  const hook = renderHook(() => useBackendConnection(deps))
  return { deps, hook, emit: (state: BackendState) => handler(state) }
}

beforeEach(() => {
  FakeSocket.all = []
  useConnection.setState(initial, true)
})

afterEach(() => {
  configureApi(null)
})

describe("useBackendConnection", () => {
  it("готовность даёт адрес запросам и WebSocket", async () => {
    const { deps, emit } = setup({ endpoints: [{ url: "http://127.0.0.1:5001", token: "t" }] })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(currentEndpoint()?.url).toBe("http://127.0.0.1:5001"))
    expect(useConnection.getState().endpoint?.url).toBe("http://127.0.0.1:5001")
    expect(FakeSocket.all.at(-1)?.url).toBe("ws://127.0.0.1:5001/ws?t=t")
    expect(deps.invalidate).toHaveBeenCalledTimes(1)
  })

  it("перезапуск на новом порту переподключает без перезагрузки окна", async () => {
    const { emit } = setup({
      endpoints: [
        { url: "http://127.0.0.1:5001", token: "t" },
        { url: "http://127.0.0.1:5002", token: "t" },
      ],
    })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(currentEndpoint()?.url).toBe("http://127.0.0.1:5001"))
    emit({ state: "restarting", attempt: 1, message: "упал" })
    await vi.waitFor(() => expect(currentEndpoint()).toBeNull())
    expect(FakeSocket.all[0].closed).toBe(true)
    expect(useConnection.getState().backend.state).toBe("restarting")
    emit({ state: "ready", port: 5002, pid: 2 })
    await vi.waitFor(() => expect(currentEndpoint()?.url).toBe("http://127.0.0.1:5002"))
    expect(FakeSocket.all.at(-1)?.url).toBe("ws://127.0.0.1:5002/ws?t=t")
  })

  it("поздний ответ о статусе не перекрывает пришедшее событие", async () => {
    let answer: (state: BackendState) => void = () => undefined
    const { emit } = setup({
      endpoints: [{ url: "http://127.0.0.1:5001", token: "t" }],
      first: () => new Promise((resolve) => (answer = resolve)),
    })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(currentEndpoint()).not.toBeNull())
    answer({ state: "starting" })
    await Promise.resolve()
    expect(useConnection.getState().backend.state).toBe("ready")
  })

  it("снятие с экрана закрывает WebSocket", async () => {
    const { emit, hook } = setup({ endpoints: [{ url: "http://127.0.0.1:5001", token: "t" }] })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1))
    hook.unmount()
    expect(FakeSocket.all[0].closed).toBe(true)
  })
})
```

**File:** `app/src/app/useEventSync.test.tsx`

```tsx
import { QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { EventSocket } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { makeItem, makeJob } from "@/test/fixtures"
import { FakeSocket } from "@/test/fake-socket"
import { createTestClient } from "@/test/render"
import { useEventSync } from "./useEventSync"

vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))

function setup() {
  const client = createTestClient()
  const socket = new EventSocket((url) => new FakeSocket(url), [100])
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  renderHook(() => useEventSync(socket), { wrapper })
  socket.connect({ url: "http://127.0.0.1:1", token: "t" })
  const server = FakeSocket.all[FakeSocket.all.length - 1]
  server.open()
  return { client, server }
}

beforeEach(() => {
  FakeSocket.all = []
})

describe("useEventSync", () => {
  it("прогресс и смена состояния задания попадают в кэш", () => {
    const { client, server } = setup()
    client.setQueryData(keys.activeJobs, [makeJob({ state: "running", items: [makeItem({ state: "downloading" })] })])
    server.send({
      type: "job_progress",
      data: {
        id: "i1",
        job_id: "j1",
        state: "downloading",
        progress: 0.5,
        downloaded_bytes: 5,
        total_bytes: 10,
        speed: 1,
        eta: 5,
      },
      ts: 1,
    })
    expect(client.getQueryData<Job[]>(keys.activeJobs)?.[0].progress).toBe(0.5)
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 2 })
    expect(client.getQueryData<Job[]>(keys.activeJobs)).toEqual([])
  })

  it("событие без загруженного списка не создаёт кэш", () => {
    const { client, server } = setup()
    server.send({ type: "job", data: makeJob({ id: "new", state: "queued" }), ts: 1 })
    expect(client.getQueryData(keys.activeJobs)).toBeUndefined()
  })

  it("решения перечитываются по событию", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "decisions", data: { count: 2 }, ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.decisions })
  })
})
```

**File:** `app/src/app/App.test.tsx`

```tsx
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { App } from "./App"

describe("App", () => {
  it("без адреса сервиса показывает ошибку и экран загрузки", async () => {
    render(<App />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Сервис не запускается")
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
    expect(document.documentElement.dataset.mica).toBe("off")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./useBackendConnection`, `./useEventSync`; `App` ещё старый, нет `alert`.

- [ ] **Step 3: Связь, события, уведомления, оформление, клавиши**

**File:** `app/src/app/useBackendConnection.ts`

```ts
import { useEffect } from "react"
import { type BackendState, type Endpoint, fetchBackendState, fetchEndpoint, onBackendState } from "@/api/backend"
import { configureApi } from "@/api/client"
import { type EventSocket, events } from "@/api/events"
import { queryClient } from "@/api/queries"
import { logInfo } from "@/lib/logging"
import { useConnection } from "@/stores/connection"

export interface ConnectionDeps {
  fetchBackendState: () => Promise<BackendState>
  fetchEndpoint: () => Promise<Endpoint | null>
  onBackendState: (handler: (state: BackendState) => void) => Promise<() => void>
  socket: EventSocket
  invalidate: () => void
}

const defaultDeps: ConnectionDeps = {
  fetchBackendState: () => fetchBackendState(),
  fetchEndpoint: () => fetchEndpoint(),
  onBackendState,
  socket: events,
  invalidate: () => void queryClient.invalidateQueries(),
}

/**
 * Связь с бэкендом: статус от оболочки, адрес и токен для запросов, WebSocket
 * событий. Новый адрес (перезапуск на другом порту) подхватывается без
 * перезагрузки окна, кэш при этом перечитывается. Событие статуса новее ответа
 * на начальный запрос, поэтому поздний ответ отбрасывается.
 */
export function useBackendConnection(deps: ConnectionDeps = defaultDeps): void {
  useEffect(() => {
    const store = useConnection.getState
    let disposed = false
    let gotEvent = false
    let dropped = false
    let current: Endpoint | null = null

    const apply = async (state: BackendState) => {
      if (disposed) return
      store().setBackend(state)
      if (state.state !== "ready") {
        current = null
        deps.socket.disconnect()
        configureApi(null)
        store().setEndpoint(null)
        return
      }
      const endpoint = await deps.fetchEndpoint()
      if (disposed || !endpoint) return
      if (current && current.url === endpoint.url && current.token === endpoint.token) return
      current = endpoint
      configureApi(endpoint)
      store().setEndpoint(endpoint)
      deps.socket.connect(endpoint)
      deps.invalidate()
    }

    const stopSocket = deps.socket.onStatus((status) => {
      const first = status === "open" && !store().everConnected
      store().setSocket(status)
      if (status === "closed") dropped = true
      if (status === "open" && dropped) {
        // Пока связи не было, события терялись: списки перечитываются.
        dropped = false
        deps.invalidate()
      }
      if (first) logInfo("интерфейс подключился к сервису")
    })

    let stopListening: (() => void) | undefined
    void deps
      .onBackendState((state) => {
        gotEvent = true
        void apply(state)
      })
      .then((stop) => {
        if (disposed) stop()
        else stopListening = stop
      })

    deps.fetchBackendState().then(
      (state) => {
        if (!gotEvent) void apply(state)
      },
      (error: unknown) => {
        if (!gotEvent) void apply({ state: "failed", message: String(error) })
      },
    )

    return () => {
      disposed = true
      stopListening?.()
      stopSocket()
      deps.socket.disconnect()
    }
  }, [deps])
}
```

**File:** `app/src/app/notices.ts`

```ts
import { toast } from "sonner"
import type { Notice } from "@/api/types"
import { notifyInBackground } from "@/lib/platform"
import type { Section } from "@/stores/navigation"

/** Сообщение бэкенда: тост, а для «нужно решение» ещё и уведомление Windows, если окно в фоне. */
export function showNotice(notice: Notice, navigate: (section: Section, tab?: string) => void): void {
  const needsDecision = notice.kind === "needs_decision"
  const action = needsDecision ? { label: "Открыть", onClick: () => navigate("organize", "decisions") } : undefined
  const show = notice.level === "error" ? toast.error : notice.level === "warning" ? toast.warning : toast.info
  show(notice.message, { action })
  if (needsDecision) void notifyInBackground("Нужно выбрать релиз", notice.message)
}
```

**File:** `app/src/app/useEventSync.ts`

```ts
import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { type ItemPatch, patchJobItem, removeJob, upsertJob } from "@/api/cache"
import { type EventSocket, events } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { showNotice } from "./notices"

function patchLists(client: QueryClient, patch: ItemPatch): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => patchJobItem(list, patch))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => patchJobItem(list, patch))
}

/** События бэкенда обновляют кэш запросов: списки не перечитываются целиком. */
export function useEventSync(socket: EventSocket = events): void {
  const client = useQueryClient()
  useEffect(() => {
    const stops = [
      socket.on("settings", (settings) => client.setQueryData(keys.settings, settings)),
      socket.on("job", (job) => {
        client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
      }),
      socket.on("job_item", (item) => patchLists(client, item)),
      socket.on("job_progress", (progress) => patchLists(client, progress)),
      socket.on("job_removed", ({ id }) => {
        client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
      }),
      socket.on("decisions", () => void client.invalidateQueries({ queryKey: keys.decisions })),
      socket.on("notice", (notice) => showNotice(notice, useNavigation.getState().navigate)),
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [client, socket])
}
```

**File:** `app/src/app/ThemeSync.tsx`

```tsx
import { useEffect } from "react"
import { useSettings } from "@/api/queries"
import { systemAccentVars } from "@/lib/accent"
import { platformInfo, setWindowTheme, systemAccent } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { useTheme } from "./theme"

/** Оформление из настроек бэкенда: тема (и тема окна для Mica), акцент, свёрнутое меню. */
export function ThemeSync() {
  const { data: settings } = useSettings()
  const { setTheme } = useTheme()
  const theme = settings?.appearance.theme
  const accent = settings?.appearance.accent
  const collapsed = settings?.appearance.sidebar_collapsed

  useEffect(() => {
    if (!theme) return
    setTheme(theme)
    void setWindowTheme(theme === "system" ? null : theme)
  }, [theme, setTheme])

  useEffect(() => {
    if (collapsed !== undefined) useNavigation.getState().setSidebarCollapsed(collapsed)
  }, [collapsed])

  useEffect(() => {
    const root = document.documentElement
    if (accent !== "system") {
      delete root.dataset.accent
      return
    }
    let cancelled = false
    void systemAccent().then((hex) => {
      const vars = hex ? systemAccentVars(hex) : null
      if (cancelled || !vars) return
      for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
      root.dataset.accent = "system"
    })
    return () => {
      cancelled = true
    }
  }, [accent])

  useEffect(() => {
    void platformInfo().then((info) => {
      document.documentElement.dataset.mica = info.mica ? "on" : "off"
    })
  }, [])

  return null
}
```

**File:** `app/src/app/useGlobalHotkeys.ts`

```ts
import { useHotkeys } from "@/hooks/useHotkeys"
import { useNavigation } from "@/stores/navigation"

/** Ctrl+K палитра, Ctrl+1..3 разделы, Ctrl+, настройки. */
export function useGlobalHotkeys(): void {
  const navigate = useNavigation((state) => state.navigate)
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  useHotkeys({
    "mod+KeyK": () => setPaletteOpen(!useNavigation.getState().paletteOpen),
    "mod+Digit1": () => navigate("download"),
    "mod+Digit2": () => navigate("queue"),
    "mod+Digit3": () => navigate("organize"),
    "mod+Comma": () => navigate("settings"),
  })
}
```

**File:** `app/src/app/App.tsx`

```tsx
import { QueryClientProvider } from "@tanstack/react-query"
import { queryClient } from "@/api/queries"
import { AppShell } from "@/components/shell/AppShell"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ThemeProvider } from "./theme"
import { ThemeSync } from "./ThemeSync"
import { useBackendConnection } from "./useBackendConnection"
import { useEventSync } from "./useEventSync"
import { useGlobalHotkeys } from "./useGlobalHotkeys"

function Runtime() {
  useBackendConnection()
  useEventSync()
  useGlobalHotkeys()
  return <ThemeSync />
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={400}>
          <Runtime />
          <AppShell />
          <Toaster position="bottom-right" duration={4000} closeButton />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
```

**File:** `app/src/main.tsx`

```tsx
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app/App"
import { installErrorLogging } from "./lib/logging"
import { installDesktopBehaviour } from "./lib/platform"
import "./index.css"

installErrorLogging()
installDesktopBehaviour()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты фронтенда.

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Проверка в браузерной панели против живого бэкенда**

**File:** `.claude/launch.json`

```json
{
  "version": "0.0.1",
  "configurations": [
    {
      "name": "backend-dev",
      "runtimeExecutable": "backend/.venv/Scripts/python.exe",
      "runtimeArgs": ["-m", "mymusic", "--dev", "--token", "devtoken", "--port", "8765", "--data-dir", ".dev-data"],
      "port": 8765
    },
    {
      "name": "app-dev",
      "runtimeExecutable": "pnpm",
      "runtimeArgs": ["--dir", "app", "dev"],
      "port": 1420
    }
  ]
}
```

В корневой `.gitignore` добавить строку `.dev-data/`. Создать `app/.env.development.local` (в git не попадает, шаблон Vite игнорирует `*.local`):

```
VITE_BACKEND_URL=http://127.0.0.1:8765
VITE_BACKEND_TOKEN=devtoken
```

Запустить `backend-dev` и `app-dev` через `preview_start`, открыть `http://localhost:1420`. Проверить:
- нет баннера соединения; строка заголовка со знаком, полем «Поиск и команды» и без кнопок окна (браузер); меню с тремя разделами и «Настройки»;
- клики по меню меняют экран с плавным появлением; Ctrl+2 и Ctrl+3 переключают разделы; Ctrl+K открывает палитру, «Светлая тема» и «Тёмная тема» переключают тему, выбор переживает перезагрузку страницы (сохранён в настройках бэкенда);
- «Свернуть меню» сжимает меню до 64 px с подсказками у иконок;
- остановить `backend-dev`: через несколько секунд появляется «Соединение потеряно, переподключаюсь...», после запуска бэкенда баннер исчезает сам;
- консоль браузера без ошибок; снимки экрана в тёмной и светлой теме.

Найденные расхождения с макетом спецификации исправляются в этом же шаге, тесты перезапускаются.

- [ ] **Step 6: Commit**

```bash
git add app/src .claude/launch.json .gitignore
git commit -m "Wire the app: backend connection, event-driven cache updates, theme sync, global hotkeys" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Оболочка Tauri: окно, надзор за бэкендом, системные команды

**Files:**
- Create (генератором): `app/src-tauri/` через `tauri init` (остаются `build.rs`, `icons/`, `.gitignore`)
- Create: `app/src-tauri/Cargo.toml`, `app/src-tauri/tauri.conf.json`, `app/src-tauri/capabilities/default.json`, `app/src-tauri/src/main.rs`, `app/src-tauri/src/lib.rs`, `app/src-tauri/src/backend.rs`, `app/src-tauri/src/system.rs`, `app/src-tauri/src/commands.rs`, `app/README.md`
- Test: модульные тесты Rust в `backend.rs`, `system.rs`, `commands.rs`; e2e-проверка собранного приложения

**Interfaces:**
- Consumes: бэкенд `python -m mymusic --port 0` с `MYMUSIC_TOKEN`, `MYMUSIC_PARENT_PID`, строкой `MYMUSIC_READY {"port": N, "pid": P}` и кодом выхода 75 (план 2c); имена команд и события из Task 3 и Task 4.
- Produces:
  - Команды: `backend_endpoint() -> Option<{url, token}>`, `backend_status() -> BackendStatus`, `restart_backend()`, `system_accent() -> Option<String>`, `platform_info() -> {mica, build}`, `open_logs()`, `open_folder(path)`, `reveal_path(path)`, `open_url(url)`.
  - Событие `backend://status` с телом `{"state": "starting"}`, `{"state": "ready", "port", "pid"}`, `{"state": "restarting", "attempt", "message"}`, `{"state": "failed", "message"}`.
  - Логи оболочки и интерфейса: `%LOCALAPPDATA%\MyMusic\logs\app.log` (ротация 2 МБ, три файла).
  - Python: `MYMUSIC_PYTHON`, иначе в отладке `backend\.venv\Scripts\python.exe` с рабочей папкой `backend`, иначе в релизе `<ресурсы>\runtime\python\python.exe` (появится в плане 4).

- [ ] **Step 1: Создать каркас Tauri**

Из `app\`:

```powershell
pnpm tauri init --ci -A "My Music" -W "My Music" -D ../dist -P http://localhost:1420 --before-dev-command "pnpm dev" --before-build-command "pnpm build"
```

Expected: `src-tauri\` с `Cargo.toml`, `tauri.conf.json`, `build.rs`, `src\`, `capabilities\`, `icons\`, `.gitignore`. Следующие шаги перезаписывают всё, кроме `build.rs`, `icons\` и `.gitignore`.

- [ ] **Step 2: Конфигурация крейта, окна и прав**

**File:** `app/src-tauri/Cargo.toml`

```toml
[package]
name = "my-music"
version = "0.1.0"
description = "My Music: загрузка и организация музыки"
authors = ["Iurii Polnikov"]
edition = "2024"
rust-version = "1.90"

[lib]
name = "my_music_lib"
crate-type = ["staticlib", "cdylib", "rlib"]

[build-dependencies]
tauri-build = { version = "2", features = [] }

[dependencies]
tauri = { version = "2", features = [] }
tauri-plugin-clipboard-manager = "2"
tauri-plugin-dialog = "2"
tauri-plugin-log = "2"
tauri-plugin-notification = "2"
tauri-plugin-opener = "2"
tauri-plugin-single-instance = "2"
tauri-plugin-window-state = "2"
serde = { version = "1", features = ["derive"] }
serde_json = "1"
log = "0.4"
getrandom = "0.4"

[target.'cfg(windows)'.dependencies]
win32job = "2"
winreg = "0.56"

[profile.release]
codegen-units = 1
lto = true
opt-level = "s"
strip = true
```

**File:** `app/src-tauri/tauri.conf.json`

```json
{
  "$schema": "../node_modules/@tauri-apps/cli/config.schema.json",
  "productName": "My Music",
  "mainBinaryName": "my-music",
  "version": "0.1.0",
  "identifier": "com.akudj.mymusic",
  "build": {
    "frontendDist": "../dist",
    "devUrl": "http://localhost:1420",
    "beforeDevCommand": "pnpm dev",
    "beforeBuildCommand": "pnpm build"
  },
  "app": {
    "windows": [
      {
        "label": "main",
        "title": "My Music",
        "width": 1280,
        "height": 820,
        "minWidth": 1024,
        "minHeight": 680,
        "center": true,
        "visible": false,
        "decorations": false,
        "transparent": true,
        "shadow": true,
        "dragDropEnabled": false,
        "windowEffects": { "effects": ["mica"] }
      }
    ],
    "security": {
      "csp": {
        "default-src": "'self' ipc: http://ipc.localhost",
        "connect-src": "'self' ipc: http://ipc.localhost http://127.0.0.1:* ws://127.0.0.1:*",
        "img-src": "'self' data: blob: https: http://127.0.0.1:*",
        "media-src": "'self' blob: http://127.0.0.1:*",
        "style-src": "'self' 'unsafe-inline'",
        "font-src": "'self' data:"
      },
      "dangerousDisableAssetCspModification": ["style-src"]
    }
  },
  "bundle": {
    "active": true,
    "targets": ["nsis"],
    "icon": ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico"],
    "windows": {
      "nsis": { "installMode": "currentUser", "languages": ["Russian"] }
    }
  }
}
```

`dragDropEnabled: false` включает HTML5-перетаскивание ссылок в окно (иначе WebView2 отдаёт drop оболочке). `visible: false`: окно показывается, когда страница загрузилась, без белой вспышки. `dangerousDisableAssetCspModification` для `style-src`: иначе Tauri добавит хэши и браузер перестанет учитывать `'unsafe-inline'`, нужный стилям Radix.

**File:** `app/src-tauri/capabilities/default.json`

```json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "description": "Окно приложения: управление окном, выбор папки, уведомления, буфер обмена, лог",
  "windows": ["main"],
  "permissions": [
    "core:default",
    "core:window:allow-start-dragging",
    "core:window:allow-minimize",
    "core:window:allow-toggle-maximize",
    "core:window:allow-close",
    "core:window:allow-show",
    "core:window:allow-unminimize",
    "core:window:allow-set-focus",
    "core:window:allow-set-theme",
    "dialog:allow-open",
    "notification:allow-is-permission-granted",
    "notification:allow-request-permission",
    "notification:allow-notify",
    "clipboard-manager:allow-read-text",
    "log:allow-log"
  ]
}
```

- [ ] **Step 3: Надзор за бэкендом (с тестами)**

**File:** `app/src-tauri/src/backend.rs`

```rust
//! Запуск Python-бэкенда и надзор за ним.
//!
//! Бэкенд получает токен через MYMUSIC_TOKEN, сам выбирает порт и печатает
//! строку `MYMUSIC_READY {"port": N, "pid": P}`. Процесс сидит в Job Object
//! с KILL_ON_JOB_CLOSE: окно закрылось или упало, бэкенд завершился вместе
//! с ним. Код выхода 75 означает просьбу о перезапуске (после обновления
//! yt-dlp). Падения перезапускаются до трёх раз за минуту, дальше failed.

use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

pub const EXIT_RESTART: i32 = 75;
pub const MAX_CRASHES: usize = 3;
pub const CRASH_WINDOW: Duration = Duration::from_secs(60);
pub const STATUS_EVENT: &str = "backend://status";
const STARTUP_TIMEOUT: Duration = Duration::from_secs(60);
const POLL_INTERVAL: Duration = Duration::from_millis(250);
const RESTART_DELAY: Duration = Duration::from_millis(800);
const READY_PREFIX: &str = "MYMUSIC_READY ";

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum BackendStatus {
    Starting,
    Ready { port: u16, pid: u32 },
    Restarting { attempt: usize, message: String },
    Failed { message: String },
}

#[derive(Clone, Debug, Serialize)]
pub struct Endpoint {
    pub url: String,
    pub token: String,
}

#[derive(Debug, Deserialize, PartialEq)]
pub struct ReadyLine {
    pub port: u16,
    #[serde(default)]
    pub pid: u32,
}

/// Строка готовности бэкенда; прочие строки дают None.
pub fn parse_ready_line(line: &str) -> Option<ReadyLine> {
    let payload = line.trim().strip_prefix(READY_PREFIX)?;
    serde_json::from_str(payload).ok()
}

/// 32 случайных байта в hex: токен API на время жизни окна.
pub fn new_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("системный генератор случайных чисел недоступен");
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// Перезапускать ли после падения: не больше MAX_CRASHES за CRASH_WINDOW.
#[derive(Debug, Default)]
pub struct CrashPolicy {
    crashes: Vec<Instant>,
}

impl CrashPolicy {
    /// Запоминает падение; true, если ещё можно перезапустить.
    pub fn record(&mut self, now: Instant) -> bool {
        self.crashes.retain(|at| now.duration_since(*at) < CRASH_WINDOW);
        self.crashes.push(now);
        self.crashes.len() <= MAX_CRASHES
    }

    pub fn attempts(&self) -> usize {
        self.crashes.len()
    }

    pub fn reset(&mut self) {
        self.crashes.clear();
    }
}

/// Папка данных: та же, что у бэкенда по умолчанию.
pub fn data_dir() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("MyMusic")
}

pub fn logs_dir() -> PathBuf {
    data_dir().join("logs")
}

#[derive(Clone, Debug)]
pub struct LaunchConfig {
    pub python: PathBuf,
    pub args: Vec<String>,
    pub cwd: Option<PathBuf>,
}

impl LaunchConfig {
    /// Python: MYMUSIC_PYTHON, в отладке backend\.venv, в релизе встроенный рантайм.
    pub fn detect(app: &AppHandle) -> Result<Self, String> {
        let dev_backend = Path::new(env!("CARGO_MANIFEST_DIR")).join("..").join("..").join("backend");
        let (python, cwd) = if let Some(custom) = std::env::var_os("MYMUSIC_PYTHON") {
            (PathBuf::from(custom), dev_backend.is_dir().then_some(dev_backend))
        } else if cfg!(debug_assertions) {
            (dev_backend.join(".venv").join("Scripts").join("python.exe"), Some(dev_backend))
        } else {
            let resources = app.path().resource_dir().map_err(|err| format!("нет папки ресурсов: {err}"))?;
            (resources.join("runtime").join("python").join("python.exe"), None)
        };
        let args = ["-m", "mymusic", "--port", "0"].map(String::from).to_vec();
        Ok(Self { python, args, cwd })
    }

    pub fn describe(&self) -> String {
        format!("{} {}", self.python.display(), self.args.join(" "))
    }
}

struct State {
    child: Option<Child>,
    status: BackendStatus,
    port: Option<u16>,
    generation: u64,
    started_at: Instant,
    crashes: CrashPolicy,
    restart_requested: bool,
    shutting_down: bool,
}

struct Shared {
    app: AppHandle,
    config: LaunchConfig,
    token: String,
    state: Mutex<State>,
    #[cfg(windows)]
    job: Option<win32job::Job>,
}

/// Надзор за процессом бэкенда. Клонируется дёшево: общее состояние за Arc.
#[derive(Clone)]
pub struct Supervisor {
    shared: Arc<Shared>,
}

impl Supervisor {
    pub fn new(app: AppHandle, config: LaunchConfig) -> Self {
        let state = State {
            child: None,
            status: BackendStatus::Starting,
            port: None,
            generation: 0,
            started_at: Instant::now(),
            crashes: CrashPolicy::default(),
            restart_requested: false,
            shutting_down: false,
        };
        Self {
            shared: Arc::new(Shared {
                app,
                config,
                token: new_token(),
                state: Mutex::new(state),
                #[cfg(windows)]
                job: create_job(),
            }),
        }
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.shared.state.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    pub fn status(&self) -> BackendStatus {
        self.lock().status.clone()
    }

    pub fn endpoint(&self) -> Option<Endpoint> {
        let state = self.lock();
        match (&state.status, state.port) {
            (BackendStatus::Ready { .. }, Some(port)) => Some(Endpoint {
                url: format!("http://127.0.0.1:{port}"),
                token: self.shared.token.clone(),
            }),
            _ => None,
        }
    }

    pub fn start(&self) {
        self.spawn();
    }

    /// Перезапуск по просьбе пользователя: счётчик падений сбрасывается.
    pub fn restart(&self) {
        let mut state = self.lock();
        state.crashes.reset();
        if let Some(child) = state.child.as_mut() {
            let _ = child.kill();
            state.restart_requested = true;
            return;
        }
        drop(state);
        self.spawn();
    }

    /// Выход приложения: процесс останавливается, новые не запускаются.
    pub fn shutdown(&self) {
        let mut state = self.lock();
        state.shutting_down = true;
        if let Some(mut child) = state.child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    fn spawn(&self) {
        let mut state = self.lock();
        if state.shutting_down {
            return;
        }
        if let Some(mut old) = state.child.take() {
            let _ = old.kill();
            let _ = old.wait();
        }
        state.generation += 1;
        let generation = state.generation;
        state.port = None;
        state.started_at = Instant::now();
        self.set_status(&mut state, BackendStatus::Starting);
        match self.command().spawn() {
            Ok(mut child) => {
                #[cfg(windows)]
                self.attach_to_job(&child);
                log::info!("бэкенд запущен, pid {}", child.id());
                let stdout = child.stdout.take();
                let stderr = child.stderr.take();
                state.child = Some(child);
                drop(state);
                if let Some(stdout) = stdout {
                    self.read_stdout(generation, stdout);
                }
                if let Some(stderr) = stderr {
                    read_stderr(stderr);
                }
                self.watch(generation);
            }
            Err(err) => {
                let message = format!("не удалось запустить {}: {err}", self.shared.config.python.display());
                log::error!("{message}");
                self.set_status(&mut state, BackendStatus::Failed { message });
            }
        }
    }

    fn command(&self) -> Command {
        let config = &self.shared.config;
        let mut command = Command::new(&config.python);
        command
            .args(&config.args)
            .env("MYMUSIC_TOKEN", &self.shared.token)
            .env("MYMUSIC_PARENT_PID", std::process::id().to_string())
            .env("PYTHONIOENCODING", "utf-8")
            .env("PYTHONUTF8", "1")
            .env("PYTHONUNBUFFERED", "1")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());
        if let Some(cwd) = &config.cwd {
            command.current_dir(cwd);
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        command
    }

    fn read_stdout(&self, generation: u64, stdout: impl Read + Send + 'static) {
        let supervisor = self.clone();
        thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                match parse_ready_line(&line) {
                    Some(ready) => supervisor.on_ready(generation, ready),
                    None if !line.trim().is_empty() => log::info!(target: "backend", "{line}"),
                    None => {}
                }
            }
        });
    }

    fn on_ready(&self, generation: u64, ready: ReadyLine) {
        let mut state = self.lock();
        if state.generation != generation || state.shutting_down {
            return;
        }
        state.port = Some(ready.port);
        log::info!("бэкенд готов: порт {}", ready.port);
        self.set_status(&mut state, BackendStatus::Ready { port: ready.port, pid: ready.pid });
    }

    /// Следит за процессом: выход и зависший запуск.
    fn watch(&self, generation: u64) {
        let supervisor = self.clone();
        thread::spawn(move || loop {
            thread::sleep(POLL_INTERVAL);
            let mut state = supervisor.lock();
            if state.generation != generation || state.shutting_down {
                return;
            }
            let timed_out =
                matches!(state.status, BackendStatus::Starting) && state.started_at.elapsed() > STARTUP_TIMEOUT;
            let Some(child) = state.child.as_mut() else { return };
            if timed_out {
                log::error!("бэкенд не ответил за {} с, останавливаю", STARTUP_TIMEOUT.as_secs());
                let _ = child.kill();
            }
            match child.try_wait() {
                Ok(Some(status)) => {
                    state.child = None;
                    drop(state);
                    supervisor.on_exit(generation, status.code());
                    return;
                }
                Ok(None) => {}
                Err(err) => log::warn!("не удалось проверить процесс бэкенда: {err}"),
            }
        });
    }

    fn on_exit(&self, generation: u64, code: Option<i32>) {
        let mut state = self.lock();
        if state.generation != generation || state.shutting_down {
            return;
        }
        state.port = None;
        if state.restart_requested || code == Some(EXIT_RESTART) {
            state.restart_requested = false;
            log::info!("бэкенд перезапускается по запросу (код {code:?})");
            drop(state);
            self.spawn();
            return;
        }
        let message = match code {
            Some(code) => format!("бэкенд завершился с кодом {code}"),
            None => "бэкенд аварийно завершился".to_string(),
        };
        log::error!("{message}");
        if state.crashes.record(Instant::now()) {
            let attempt = state.crashes.attempts();
            self.set_status(&mut state, BackendStatus::Restarting { attempt, message });
            drop(state);
            thread::sleep(RESTART_DELAY);
            if self.lock().generation == generation {
                self.spawn();
            }
        } else {
            self.set_status(&mut state, BackendStatus::Failed { message: format!("{message}; подробности в логах") });
        }
    }

    fn set_status(&self, state: &mut State, status: BackendStatus) {
        state.status = status.clone();
        if let Err(err) = self.shared.app.emit(STATUS_EVENT, status) {
            log::warn!("не удалось отправить статус бэкенда: {err}");
        }
    }

    #[cfg(windows)]
    fn attach_to_job(&self, child: &Child) {
        use std::os::windows::io::AsRawHandle;
        if let Some(job) = &self.shared.job {
            if let Err(err) = job.assign_process(child.as_raw_handle() as isize) {
                log::warn!("бэкенд не привязан к Job Object: {err:?}");
            }
        }
    }
}

fn read_stderr(stderr: impl Read + Send + 'static) {
    thread::spawn(move || {
        for line in BufReader::new(stderr).lines() {
            let Ok(line) = line else { break };
            if !line.trim().is_empty() {
                log::warn!(target: "backend", "{line}");
            }
        }
    });
}

/// Job Object с KILL_ON_JOB_CLOSE: живёт, пока жив процесс окна.
#[cfg(windows)]
fn create_job() -> Option<win32job::Job> {
    let job = match win32job::Job::create() {
        Ok(job) => job,
        Err(err) => {
            log::warn!("Job Object не создан: {err:?}");
            return None;
        }
    };
    let mut info = job.query_extended_limit_info().ok()?;
    info.limit_kill_on_job_close();
    job.set_extended_limit_info(&info).ok()?;
    Some(job)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ready_line_parsed() {
        assert_eq!(
            parse_ready_line(r#"MYMUSIC_READY {"port": 51234, "pid": 77}"#),
            Some(ReadyLine { port: 51234, pid: 77 })
        );
        assert_eq!(parse_ready_line("  MYMUSIC_READY {\"port\": 1}\r"), Some(ReadyLine { port: 1, pid: 0 }));
    }

    #[test]
    fn other_lines_ignored() {
        assert_eq!(parse_ready_line("INFO started"), None);
        assert_eq!(parse_ready_line("MYMUSIC_READY not-json"), None);
        assert_eq!(parse_ready_line(r#"MYMUSIC_READY {"port": 70000}"#), None);
    }

    #[test]
    fn token_is_random_hex() {
        let first = new_token();
        let second = new_token();
        assert_eq!(first.len(), 64);
        assert!(first.chars().all(|c| c.is_ascii_hexdigit()));
        assert_ne!(first, second);
    }

    #[test]
    fn crash_policy_allows_three_per_minute() {
        let mut policy = CrashPolicy::default();
        let start = Instant::now();
        assert!(policy.record(start));
        assert!(policy.record(start + Duration::from_secs(10)));
        assert!(policy.record(start + Duration::from_secs(20)));
        assert!(!policy.record(start + Duration::from_secs(30)));
    }

    #[test]
    fn old_crashes_expire() {
        let mut policy = CrashPolicy::default();
        let start = Instant::now();
        for second in [0, 1, 2] {
            assert!(policy.record(start + Duration::from_secs(second)));
        }
        assert!(policy.record(start + Duration::from_secs(65)));
        assert_eq!(policy.attempts(), 1);
    }

    #[test]
    fn status_serializes_with_state_tag() {
        let ready = serde_json::to_value(BackendStatus::Ready { port: 5, pid: 9 }).unwrap();
        assert_eq!(ready, serde_json::json!({"state": "ready", "port": 5, "pid": 9}));
        let starting = serde_json::to_value(BackendStatus::Starting).unwrap();
        assert_eq!(starting, serde_json::json!({"state": "starting"}));
        let restarting = serde_json::to_value(BackendStatus::Restarting { attempt: 2, message: "x".into() }).unwrap();
        assert_eq!(restarting, serde_json::json!({"state": "restarting", "attempt": 2, "message": "x"}));
    }

    #[test]
    fn data_dir_is_my_music() {
        assert!(data_dir().ends_with("MyMusic"));
        assert!(logs_dir().ends_with("logs"));
    }
}
```

- [ ] **Step 4: Системные сведения и команды (с тестами)**

**File:** `app/src-tauri/src/system.rs`

```rust
//! Системные сведения Windows: акцент, поддержка Mica.

/// DWORD AccentColor из реестра DWM хранится как 0xAABBGGRR.
pub fn accent_from_abgr(value: u32) -> String {
    let red = value & 0xff;
    let green = (value >> 8) & 0xff;
    let blue = (value >> 16) & 0xff;
    format!("#{red:02x}{green:02x}{blue:02x}")
}

/// Mica есть в Windows 11 (сборка 22000+) и видна при включённой прозрачности.
pub fn supports_mica(build: u32, transparency: bool) -> bool {
    build >= 22000 && transparency
}

#[cfg(windows)]
mod imp {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

    pub fn accent() -> Option<String> {
        let key = RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\Microsoft\Windows\DWM").ok()?;
        let value: u32 = key.get_value("AccentColor").ok()?;
        Some(super::accent_from_abgr(value))
    }

    pub fn build() -> u32 {
        RegKey::predef(HKEY_LOCAL_MACHINE)
            .open_subkey(r"SOFTWARE\Microsoft\Windows NT\CurrentVersion")
            .and_then(|key| key.get_value::<String, _>("CurrentBuildNumber"))
            .ok()
            .and_then(|value| value.trim().parse().ok())
            .unwrap_or(0)
    }

    pub fn transparency() -> bool {
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")
            .and_then(|key| key.get_value::<u32, _>("EnableTransparency"))
            .map(|value| value != 0)
            .unwrap_or(true)
    }
}

#[cfg(not(windows))]
mod imp {
    pub fn accent() -> Option<String> {
        None
    }

    pub fn build() -> u32 {
        0
    }

    pub fn transparency() -> bool {
        false
    }
}

pub fn system_accent() -> Option<String> {
    imp::accent()
}

pub fn windows_build() -> u32 {
    imp::build()
}

pub fn transparency_enabled() -> bool {
    imp::transparency()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accent_converts_abgr_to_rgb_hex() {
        assert_eq!(accent_from_abgr(0xffd4_7800), "#0078d4");
        assert_eq!(accent_from_abgr(0xff00_ff00), "#00ff00");
        assert_eq!(accent_from_abgr(0), "#000000");
    }

    #[test]
    fn mica_needs_windows_11_and_transparency() {
        assert!(supports_mica(22621, true));
        assert!(!supports_mica(19045, true));
        assert!(!supports_mica(26100, false));
    }

    #[cfg(windows)]
    #[test]
    fn this_machine_reports_a_build() {
        assert!(windows_build() > 10000);
    }
}
```

**File:** `app/src-tauri/src/commands.rs`

```rust
//! Команды для интерфейса.

use std::path::Path;

use serde::Serialize;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;

use crate::backend::{self, BackendStatus, Endpoint, Supervisor};
use crate::system;

#[tauri::command]
pub fn backend_endpoint(supervisor: State<'_, Supervisor>) -> Option<Endpoint> {
    supervisor.endpoint()
}

#[tauri::command]
pub fn backend_status(supervisor: State<'_, Supervisor>) -> BackendStatus {
    supervisor.status()
}

#[tauri::command]
pub fn restart_backend(supervisor: State<'_, Supervisor>) {
    supervisor.restart();
}

#[tauri::command]
pub fn system_accent() -> Option<String> {
    system::system_accent()
}

#[derive(Debug, Serialize)]
pub struct PlatformInfo {
    pub mica: bool,
    pub build: u32,
}

#[tauri::command]
pub fn platform_info() -> PlatformInfo {
    let build = system::windows_build();
    PlatformInfo { mica: system::supports_mica(build, system::transparency_enabled()), build }
}

#[tauri::command]
pub fn open_logs(app: AppHandle) -> Result<(), String> {
    let dir = backend::logs_dir();
    std::fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(|err| err.to_string())
}

/// Открывает папку в проводнике. Только папки: файл открылся бы своей программой.
#[tauri::command]
pub fn open_folder(app: AppHandle, path: String) -> Result<(), String> {
    if !Path::new(&path).is_dir() {
        return Err(format!("папка не найдена: {path}"));
    }
    app.opener().open_path(path, None::<&str>).map_err(|err| err.to_string())
}

/// Показывает файл или папку в проводнике, ничего не запуская.
#[tauri::command]
pub fn reveal_path(app: AppHandle, path: String) -> Result<(), String> {
    if !Path::new(&path).exists() {
        return Err(format!("не найдено: {path}"));
    }
    app.opener().reveal_item_in_dir(&path).map_err(|err| err.to_string())
}

/// Ссылка в браузере: только http и https.
#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> Result<(), String> {
    if !is_web_url(&url) {
        return Err("поддерживаются только ссылки http и https".into());
    }
    app.opener().open_url(url, None::<&str>).map_err(|err| err.to_string())
}

pub fn is_web_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    let rest = lower.strip_prefix("https://").or_else(|| lower.strip_prefix("http://"));
    matches!(rest, Some(rest) if !rest.is_empty() && !rest.chars().any(char::is_whitespace))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_web_links_are_opened() {
        assert!(is_web_url("https://musicbrainz.org/release/1"));
        assert!(is_web_url("HTTP://Example.com"));
        assert!(!is_web_url("file:///C:/Windows/notepad.exe"));
        assert!(!is_web_url("javascript:alert(1)"));
        assert!(!is_web_url("https://"));
        assert!(!is_web_url("https://a b"));
    }
}
```

- [ ] **Step 5: Точка входа**

**File:** `app/src-tauri/src/main.rs`

```rust
// Без консольного окна в релизной сборке Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    my_music_lib::run();
}
```

**File:** `app/src-tauri/src/lib.rs`

```rust
//! Оболочка My Music: окно, запуск и надзор за Python-бэкендом, системные команды.

mod backend;
mod commands;
mod system;

use tauri::Manager;
use tauri::webview::PageLoadEvent;
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};
use tauri_plugin_window_state::StateFlags;

use backend::{LaunchConfig, Supervisor};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        // Второй запуск только поднимает уже открытое окно.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(log_plugin())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all() & !StateFlags::VISIBLE & !StateFlags::DECORATIONS)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let config = LaunchConfig::detect(app.handle())?;
            log::info!("запуск бэкенда: {}", config.describe());
            let supervisor = Supervisor::new(app.handle().clone(), config);
            supervisor.start();
            app.manage(supervisor);
            Ok(())
        })
        // Окно создаётся скрытым и показывается, когда интерфейс загрузился.
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Finished {
                let _ = webview.window().show();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::backend_endpoint,
            commands::backend_status,
            commands::restart_backend,
            commands::system_accent,
            commands::platform_info,
            commands::open_logs,
            commands::open_folder,
            commands::reveal_path,
            commands::open_url,
        ])
        .build(tauri::generate_context!())
        .expect("не удалось собрать приложение Tauri");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(supervisor) = handle.try_state::<Supervisor>() {
                supervisor.shutdown();
            }
        }
    });
}

/// Лог оболочки и интерфейса в %LOCALAPPDATA%\MyMusic\logs\app.log, в отладке ещё и в консоль.
fn log_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    let mut builder = tauri_plugin_log::Builder::new()
        .clear_targets()
        .target(Target::new(TargetKind::Folder { path: backend::logs_dir(), file_name: Some("app".into()) }))
        .max_file_size(2 * 1024 * 1024)
        .rotation_strategy(RotationStrategy::KeepSome(3))
        .level(log::LevelFilter::Info);
    if cfg!(debug_assertions) {
        builder = builder.target(Target::new(TargetKind::Stdout)).level(log::LevelFilter::Debug);
    }
    builder.build()
}
```

- [ ] **Step 6: Run Rust tests**

Run: `cargo test` (из `app\src-tauri\`, первая сборка идёт несколько минут)
Expected: PASS, 11 тестов (backend 7, system 3, commands 1), сборка без предупреждений. Предупреждения компилятора исправляются.

- [ ] **Step 7: README приложения**

**File:** `app/README.md`

````markdown
# My Music: интерфейс и оболочка

Tauri 2 + React 19 + TypeScript + Vite + Tailwind 4 + shadcn/ui. Python-бэкенд из `../backend` оболочка запускает сама.

## Разработка

```powershell
pnpm install
pnpm tauri dev
```

Оболочка берёт Python из `..\backend\.venv` (или из переменной `MYMUSIC_PYTHON`), выдаёт бэкенду токен, ждёт строку готовности с портом, держит процесс в Job Object (закрыли окно, бэкенд завершился) и перезапускает его при сбое, до трёх раз за минуту. Логи: `%LOCALAPPDATA%\MyMusic\logs`: `app.log` (оболочка и интерфейс) и `backend.log`.

### Интерфейс в браузере без Tauri

1. Бэкенд: `..\backend\.venv\Scripts\python.exe -m mymusic --dev --token devtoken --port 8765 --data-dir ..\.dev-data`
2. Файл `app\.env.development.local`:

   ```
   VITE_BACKEND_URL=http://127.0.0.1:8765
   VITE_BACKEND_TOKEN=devtoken
   ```

3. `pnpm dev` и http://localhost:1420

Кнопки окна, Mica и системный акцент в браузере недоступны, остальное работает.

## Проверки

```powershell
pnpm test
pnpm build
pnpm lint
cd src-tauri; cargo test
```

## Типы API

После изменения моделей бэкенда: `pnpm gen:api` (или `..\scripts\gen-api.ps1`). Файл `src/api/schema.d.ts` генерируется из OpenAPI и вручную не правится. События WebSocket описаны схемой `EventPayloads`.
````

- [ ] **Step 8: Сборка и e2e-проверка окна**

Из `app\`:

```powershell
pnpm tauri build --debug --no-bundle
```

Expected: `src-tauri\target\debug\my-music.exe` (интерфейс встроен, Python из `backend\.venv`).

Проверка жизненного цикла (PowerShell, из `app\`):

```powershell
$log = "$env:LOCALAPPDATA\MyMusic\logs\app.log"
$before = if (Test-Path $log) { (Get-Content $log).Count } else { 0 }
$app = Start-Process -FilePath .\src-tauri\target\debug\my-music.exe -PassThru
Start-Sleep -Seconds 15
$fresh = Get-Content $log | Select-Object -Skip $before
$fresh
(Get-Process -Id $app.Id).MainWindowTitle
```

Expected в свежих строках лога: `бэкенд запущен, pid N`, `бэкенд готов: порт P`, `[ui] интерфейс подключился к сервису`; заголовок окна `My Music`. Номер N записывается.

```powershell
$null = $app.CloseMainWindow(); Start-Sleep -Seconds 3
Get-Process -Id $app.Id -ErrorAction SilentlyContinue
Get-Process -Id <N> -ErrorAction SilentlyContinue
```

Expected: оба процесса исчезли (обычное закрытие останавливает бэкенд). Повторить запуск, взять новый pid бэкенда, затем убить окно жёстко: `Stop-Process -Id $app.Id -Force`, через 2 секунды `Get-Process -Id <новый N>` ничего не находит: бэкенд погиб вместе с окном через Job Object.

Если окно не появилось или в логе нет строки интерфейса, причина ищется в `app.log` и `backend.log` (CSP, права capabilities, путь к Python), исправляется, проверка повторяется.

- [ ] **Step 9: Commit**

```bash
git add app/src-tauri app/README.md
git commit -m "Add Tauri shell: Mica window, backend supervisor with Job Object, system commands" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- `backend\.venv\Scripts\python.exe -m pytest -q` (из `backend\`): все тесты бэкенда, страж событий без расхождений.
- `pnpm test`, `pnpm build`, `pnpm lint` (из `app\`): зелёные.
- `cargo test` (из `app\src-tauri\`): зелёный.
- Поиск длинного тире по изменённым файлам: `git diff main --name-only | ForEach-Object { Select-String -Path $_ -Pattern ([char]0x2014) }` ничего не находит (кроме существующего регулярного выражения music-tidy вне этого репозитория).
- Браузерная панель (Task 6) и собранное окно (Task 7) проверены.
