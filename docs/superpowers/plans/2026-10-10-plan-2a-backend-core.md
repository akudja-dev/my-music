# План 2a: ядро бэкенда (FastAPI, настройки, события, инструменты, yt-dlp)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Рабочий Python-бэкенд `mymusic` с защищённым API, настройками, ключами, пресетами, шиной событий и WebSocket, поиском и установкой ffmpeg, JS-рантайма и fpcalc, обновляемым yt-dlp.

**Architecture:** Пакет `backend/mymusic`. `AppContext` собирает пути, SQLite, настройки, ключи, шину и сервисы. `create_app(ctx)` строит FastAPI с ASGI-мидлварью авторизации (токен в заголовке или параметре `t`, проверка Origin) и CORS снаружи. Сервисы публикуют события в `EventBus`, WebSocket `/ws` раздаёт их клиентам. Загрузка (2b) и организация (2c) добавятся в контекст позже.

**Tech Stack:** Python 3.13, FastAPI 0.143, Starlette 1.7, uvicorn 0.54, Pydantic 2.14, keyring, packaging, requests, pytest, httpx.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, разделы 1, 3 («Внутри»: ffmpeg, JS-рантайм, обновление yt-dlp), 6 (настройки, API, безопасность).

**Окружение:** `backend\.venv` уже создан, music-tidy стоит в нём editable. Все команды из `E:\Claude_projects\my-music\backend`. Тесты: `.\.venv\Scripts\python.exe -m pytest -q`.

## Global Constraints

- Бэкенд принимает только запросы с токеном; без токена 401, чужой Origin 403. Preflight OPTIONS проходит без токена.
- Разрешённые Origin по умолчанию: `http://tauri.localhost`, `https://tauri.localhost`, `tauri://localhost`, `http://localhost:1420`, `http://127.0.0.1:1420`.
- Данные приложения в `%LOCALAPPDATA%\MyMusic`; ключи Last.fm и AcoustID в диспетчере учётных данных Windows (сервис `MyMusic`).
- Обновление yt-dlp только с PyPI и только с совпавшим sha256; распаковка не выходит за пределы целевой папки.
- Внешние программы запускаются с `CREATE_NO_WINDOW`, чтобы в GUI не мигали консоли.
- Код выхода 75 означает «перезапустите меня» (после обновления yt-dlp).
- Никаких длинных тире в коде, комментариях, сообщениях и коммитах. Комментарии и сообщения пользователю по-русски. Без эмодзи. Коммиты заканчиваются `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Повреждённая или старая запись настроек в базе (поле исчезло или добавилось в новой версии): запуск не падает, неизвестные поля отбрасываются, недостающие получают значения по умолчанию.
2. WebSocket-клиент отключился посреди потока событий: обработчик завершается, очередь отписывается, сервер не копит сообщения для мёртвого клиента.
3. Архив yt-dlp с путём `../` внутри: установка отклоняется, указатель версии не меняется.
4. Прореженное событие прогресса пришло после финального «готово»: финальное событие отменяет ждущее.
5. Пользователь указал в настройках несуществующую папку библиотеки: 422 с понятным текстом, настройки не сохраняются.

---

### Task 1: Каркас пакета, пути, логи

**Files:**
- Create: `backend/pyproject.toml`, `backend/mymusic/__init__.py`, `backend/mymusic/paths.py`, `backend/mymusic/logs.py`, `backend/tests/conftest.py`
- Test: `backend/tests/test_paths_logs.py`

**Interfaces:**
- Produces: `AppPaths(root)` со свойствами `db, musictidy, runtime, packages, tools, preview_cache, logs` и `ensure()`; `default_root() -> Path`; `SecretMasker.add(value)`, глобальный `MASKER`; `setup_logging(log_dir, verbose=False)`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/conftest.py`

```python
"""Общие фикстуры тестов бэкенда."""

from __future__ import annotations

import pytest

from mymusic.paths import AppPaths

TOKEN = "test-token-0123456789"


@pytest.fixture()
def token() -> str:
    return TOKEN


@pytest.fixture()
def paths(tmp_path) -> AppPaths:
    return AppPaths(tmp_path / "data").ensure()
```

**File:** `backend/tests/test_paths_logs.py`

```python
"""Пути данных приложения и логи."""

from __future__ import annotations

import logging

import pytest

from mymusic.logs import MASKER, SecretMasker, setup_logging
from mymusic.paths import AppPaths, default_root


def test_ensure_creates_tree(tmp_path):
    paths = AppPaths(tmp_path / "data").ensure()
    for folder in (paths.root, paths.musictidy, paths.packages, paths.tools,
                   paths.preview_cache, paths.logs):
        assert folder.is_dir()
    assert paths.db == tmp_path / "data" / "app.db"
    assert paths.packages == tmp_path / "data" / "runtime" / "packages"


def test_default_root_uses_localappdata(monkeypatch, tmp_path):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    assert default_root() == tmp_path / "MyMusic"


def test_masker_hides_secrets():
    masker = SecretMasker()
    masker.add("supersecret42")
    record = logging.LogRecord("x", logging.INFO, __file__, 1, "key=%s", ("supersecret42",), None)
    masker.filter(record)
    assert record.getMessage() == "key=***"


def test_short_values_are_not_masked():
    masker = SecretMasker()
    masker.add("abc")
    record = logging.LogRecord("x", logging.INFO, __file__, 1, "abc", None, None)
    masker.filter(record)
    assert record.getMessage() == "abc"


@pytest.fixture()
def restore_root_logging():
    root = logging.getLogger()
    saved = list(root.handlers), root.level
    yield
    for handler in list(root.handlers):
        root.removeHandler(handler)
        handler.close()
    for handler in saved[0]:
        root.addHandler(handler)
    root.setLevel(saved[1])


def test_setup_logging_writes_masked_file(tmp_path, restore_root_logging):
    setup_logging(tmp_path)
    MASKER.add("tokenvalue123")
    logging.getLogger("mymusic.test").warning("value tokenvalue123 here")
    for handler in logging.getLogger().handlers:
        handler.flush()
    text = (tmp_path / "backend.log").read_text(encoding="utf-8")
    assert "value *** here" in text
    assert "tokenvalue123" not in text
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/pyproject.toml`

```toml
[build-system]
requires = ["setuptools>=69"]
build-backend = "setuptools.build_meta"

[project]
name = "mymusic"
version = "0.1.0"
description = "Бэкенд My Music: загрузка через yt-dlp и организация через music-tidy"
requires-python = ">=3.12"
dependencies = [
    "fastapi>=0.115",
    "uvicorn>=0.30",
    "websockets>=13",
    "pydantic>=2.8",
    "keyring>=25",
    "send2trash>=1.8",
    "packaging>=24",
    "requests>=2.31",
    "ytmusicapi>=1.8",
    "yt-dlp>=2026.7.4",
    "yt-dlp-ejs>=0.8",
    "music-tidy>=1.1.0",
]

[project.optional-dependencies]
dev = ["pytest>=8", "httpx>=0.27"]

[tool.setuptools.packages.find]
include = ["mymusic*"]

[tool.pytest.ini_options]
testpaths = ["tests"]
markers = ["network: тесты, которым нужен интернет"]
addopts = "-m 'not network'"
```

**File:** `backend/mymusic/__init__.py`

```python
"""My Music: бэкенд десктопного приложения.

Загрузка музыки через yt-dlp и организация библиотеки через music-tidy.
"""

__version__ = "0.1.0"
APP_NAME = "MyMusic"
```

**File:** `backend/mymusic/paths.py`

```python
"""Где приложение хранит свои данные."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class AppPaths:
    """Папки данных приложения относительно корня (обычно %LOCALAPPDATA%\\MyMusic)."""

    root: Path

    @property
    def db(self) -> Path:
        return self.root / "app.db"

    @property
    def musictidy(self) -> Path:
        return self.root / "musictidy"

    @property
    def runtime(self) -> Path:
        return self.root / "runtime"

    @property
    def packages(self) -> Path:
        return self.runtime / "packages"

    @property
    def tools(self) -> Path:
        return self.root / "tools"

    @property
    def preview_cache(self) -> Path:
        return self.root / "cache" / "preview"

    @property
    def logs(self) -> Path:
        return self.root / "logs"

    def ensure(self) -> "AppPaths":
        for folder in (self.root, self.musictidy, self.packages, self.tools,
                       self.preview_cache, self.logs):
            folder.mkdir(parents=True, exist_ok=True)
        return self


def default_root() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(base) / "MyMusic"
```

**File:** `backend/mymusic/logs.py`

```python
"""Логи бэкенда: файл с ротацией и маскировка ключей."""

from __future__ import annotations

import logging
import logging.handlers
import threading
from pathlib import Path
from typing import Optional

FORMAT = "%(asctime)s %(levelname)-7s %(name)s: %(message)s"
NOISY = ("urllib3", "asyncio", "multipart", "httpcore", "httpx", "websockets")


class SecretMasker(logging.Filter):
    """Заменяет известные секреты в записях лога на ***."""

    def __init__(self) -> None:
        super().__init__()
        self._secrets: set[str] = set()
        self._lock = threading.Lock()

    def add(self, value: Optional[str]) -> None:
        # Короткие строки маскировать опасно: они встречаются в обычном тексте.
        if value and len(value) >= 6:
            with self._lock:
                self._secrets.add(value)

    def filter(self, record: logging.LogRecord) -> bool:
        with self._lock:
            secrets = list(self._secrets)
        if not secrets:
            return True
        message = record.getMessage()
        masked = message
        for secret in secrets:
            masked = masked.replace(secret, "***")
        if masked != message:
            record.msg = masked
            record.args = None
        return True


MASKER = SecretMasker()


def setup_logging(log_dir: Path, verbose: bool = False) -> None:
    """Пишет подробный лог в файл с ротацией; с verbose ещё и в консоль."""
    log_dir.mkdir(parents=True, exist_ok=True)
    formatter = logging.Formatter(FORMAT)
    file_handler = logging.handlers.RotatingFileHandler(
        log_dir / "backend.log", maxBytes=5_000_000, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(formatter)
    file_handler.addFilter(MASKER)
    handlers: list[logging.Handler] = [file_handler]
    if verbose:
        stream = logging.StreamHandler()
        stream.setFormatter(formatter)
        stream.addFilter(MASKER)
        handlers.append(stream)
    logging.basicConfig(level=logging.DEBUG, handlers=handlers, force=True)
    for name in NOISY:
        logging.getLogger(name).setLevel(logging.WARNING)
```

- [ ] **Step 4: Install the package and run tests**

Run: `.\.venv\Scripts\python.exe -m pip install -q -e ".[dev]"` и `.\.venv\Scripts\python.exe -m pytest -q`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add backend/pyproject.toml backend/mymusic backend/tests
git commit -m "Scaffold backend package with app paths and masked logging"
```

---

### Task 2: База, настройки, ключи, пресеты

**Files:**
- Create: `backend/mymusic/db.py`, `backend/mymusic/models.py`, `backend/mymusic/settings.py`, `backend/mymusic/keystore.py`, `backend/mymusic/keycheck.py`, `backend/mymusic/presets.py`
- Test: `backend/tests/test_db.py`, `backend/tests/test_settings.py`, `backend/tests/test_keystore.py`, `backend/tests/test_presets.py`

**Interfaces:**
- Produces:
  - `Database(path)`: `execute(sql, params)`, `query(sql, params) -> list[Row]`, `query_one(...)`, `transaction()` (контекстный менеджер), `close()`; `MIGRATIONS: list[str]`; таблицы `settings, presets, jobs, job_items, archive, decisions, runs`.
  - `DownloadOptions(format, mp3_quality, sponsorblock, split_chapters)`.
  - `Settings` с разделами `library, download, organize, tools, appearance` и полем `onboarded`; `SettingsStore(db, on_change=None, defaults_factory=default_settings)`: `get()`, `merged(patch)`, `save(settings)`, `update(patch)`; `check_library(settings) -> str | None`, `ensure_inbox(settings) -> Path | None`, `suggest_library_root() -> Path`, `deep_merge`.
  - `SECRET_NAMES`, `KeyringSecretStore`, `MemorySecretStore`, `validate_name`, `secrets_status`, `discover_env_file`, `import_env(store, path) -> list[str]`.
  - `verify_lastfm(key, get) -> str`, `verify_acoustid(key, get) -> str` (`ok | invalid | missing | error`), `requests_get_json(url, params)`.
  - `Preset(id, name, options, builtin)`, `PresetStore(db)`: `list()`, `get(id)`, `create(name, options)`, `delete(id)`.

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/test_db.py`

```python
"""SQLite приложения и миграции."""

from __future__ import annotations

import pytest

from mymusic.db import MIGRATIONS, Database

TABLES = {"settings", "presets", "jobs", "job_items", "archive", "decisions", "runs"}


def test_migrations_create_schema(tmp_path):
    db = Database(tmp_path / "app.db")
    names = {row["name"] for row in db.query("SELECT name FROM sqlite_master WHERE type='table'")}
    assert TABLES <= names
    assert db.query_one("PRAGMA user_version")[0] == len(MIGRATIONS)
    db.close()


def test_reopen_keeps_data(tmp_path):
    db = Database(tmp_path / "app.db")
    db.execute("INSERT INTO settings(key, value) VALUES('a', '1')")
    db.close()
    again = Database(tmp_path / "app.db")
    assert again.query_one("SELECT value FROM settings WHERE key='a'")["value"] == "1"
    assert again.query_one("PRAGMA user_version")[0] == len(MIGRATIONS)
    again.close()


def test_transaction_rolls_back(tmp_path):
    db = Database(tmp_path / "app.db")
    with pytest.raises(RuntimeError):
        with db.transaction() as conn:
            conn.execute("INSERT INTO settings(key, value) VALUES('b', '2')")
            raise RuntimeError("boom")
    assert db.query_one("SELECT value FROM settings WHERE key='b'") is None
    db.close()
```

**File:** `backend/tests/test_settings.py`

```python
"""Модель настроек и хранение."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from mymusic.db import Database
from mymusic.settings import (
    Settings,
    SettingsStore,
    check_library,
    deep_merge,
    ensure_inbox,
)


@pytest.fixture()
def db(tmp_path):
    database = Database(tmp_path / "app.db")
    yield database
    database.close()


def make_store(db, **kwargs) -> SettingsStore:
    return SettingsStore(db, defaults_factory=Settings, **kwargs)


def test_defaults(db):
    settings = make_store(db).get()
    assert settings.download.concurrency == 3
    assert settings.library.root is None
    assert settings.organize.auto_organize is True
    assert settings.library.inbox_name == "_inbox"


def test_update_merges_and_persists(db):
    store = make_store(db)
    store.update({"download": {"concurrency": 5}})
    assert store.get().download.concurrency == 5
    assert store.get().download.sponsorblock is True
    assert make_store(db).get().download.concurrency == 5


def test_invalid_value_rejected(db):
    store = make_store(db)
    with pytest.raises(ValidationError):
        store.update({"download": {"concurrency": 50}})
    assert store.get().download.concurrency == 3


def test_unknown_key_rejected(db):
    with pytest.raises(ValidationError):
        make_store(db).update({"download": {"concurency": 2}})


def test_thresholds_order(db):
    with pytest.raises(ValidationError):
        make_store(db).update({"organize": {"auto_accept": 0.5, "ask_below": 0.6}})


def test_on_change_called(db):
    seen = []
    make_store(db, on_change=seen.append).update({"appearance": {"theme": "dark"}})
    assert seen[0].appearance.theme == "dark"


def test_get_returns_copy(db):
    store = make_store(db)
    settings = store.get()
    settings.download.concurrency = 7
    assert store.get().download.concurrency == 3


def test_stale_stored_settings_are_tolerated(db):
    db.execute(
        "INSERT INTO settings(key, value) VALUES('settings', ?)",
        ('{"download": {"concurrency": 4, "removed_field": 1}, "gone": {}}',),
    )
    settings = make_store(db).get()
    assert settings.download.concurrency == 4
    assert settings.organize.auto_accept == 0.85


def test_deep_merge():
    assert deep_merge({"a": {"b": 1, "c": 2}}, {"a": {"c": 3}}) == {"a": {"b": 1, "c": 3}}


def test_check_library_and_inbox(tmp_path):
    settings = Settings()
    assert check_library(settings) is None
    settings.library.root = str(tmp_path / "missing")
    assert "не найдена" in check_library(settings)
    settings.library.root = str(tmp_path)
    assert check_library(settings) is None
    assert ensure_inbox(settings) == tmp_path / "_inbox"
    assert (tmp_path / "_inbox").is_dir()
```

**File:** `backend/tests/test_keystore.py`

```python
"""Ключи API: хранение, импорт из .env, проверка."""

from __future__ import annotations

import pytest

from mymusic import keystore
from mymusic.keycheck import verify_acoustid, verify_lastfm
from mymusic.keystore import (
    KeyringSecretStore,
    MemorySecretStore,
    import_env,
    secrets_status,
    validate_name,
)


def test_memory_store_roundtrip():
    store = MemorySecretStore()
    store.set("lastfm_api_key", "abc")
    assert store.get("lastfm_api_key") == "abc"
    store.set("lastfm_api_key", None)
    assert store.get("lastfm_api_key") is None


def test_status():
    store = MemorySecretStore({"acoustid_api_key": "k"})
    assert secrets_status(store) == {"lastfm_api_key": False, "acoustid_api_key": True}


def test_validate_name():
    validate_name("lastfm_api_key")
    with pytest.raises(KeyError):
        validate_name("password")


def test_import_env(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# comment\nLASTFM_API_KEY=abc123456\nACOUSTID_API_KEY=\n", encoding="utf-8")
    store = MemorySecretStore()
    assert import_env(store, env) == ["lastfm_api_key"]
    assert store.get("lastfm_api_key") == "abc123456"


def test_keyring_store_uses_service(monkeypatch):
    import keyring

    data = {}
    monkeypatch.setattr(keyring, "get_password", lambda service, name: data.get((service, name)))
    monkeypatch.setattr(keyring, "set_password", lambda service, name, value: data.__setitem__((service, name), value))
    monkeypatch.setattr(keyring, "delete_password", lambda service, name: data.pop((service, name)))
    store = KeyringSecretStore()
    store.set("acoustid_api_key", "secret")
    assert data == {(keystore.SERVICE, "acoustid_api_key"): "secret"}
    assert store.get("acoustid_api_key") == "secret"
    store.set("acoustid_api_key", None)
    assert store.get("acoustid_api_key") is None


class TestVerify:
    def test_lastfm(self):
        assert verify_lastfm(None) == "missing"
        assert verify_lastfm("k", lambda url, params: {"error": 10, "message": "Invalid API key"}) == "invalid"
        assert verify_lastfm("k", lambda url, params: {"artist": {"name": "Cher"}}) == "ok"
        assert verify_lastfm("k", lambda url, params: None) == "error"

    def test_acoustid(self):
        assert verify_acoustid("") == "missing"
        assert verify_acoustid("k", lambda url, params: {"status": "ok", "results": []}) == "ok"
        bad = {"status": "error", "error": {"code": 4, "message": "invalid API key"}}
        assert verify_acoustid("k", lambda url, params: bad) == "invalid"
        assert verify_acoustid("k", lambda url, params: {"status": "error", "error": {"code": 3}}) == "error"
```

**File:** `backend/tests/test_presets.py`

```python
"""Пресеты загрузки."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from mymusic.db import Database
from mymusic.models import DownloadOptions
from mymusic.presets import PresetStore


@pytest.fixture()
def store(tmp_path):
    db = Database(tmp_path / "app.db")
    yield PresetStore(db)
    db.close()


def test_builtins_first(store):
    assert [p.id for p in store.list()][:3] == ["original", "mp3-320", "m4a"]
    assert store.get("mp3-320").options.format == "mp3"


def test_create_and_delete(store):
    preset = store.create("  Opus  ", DownloadOptions(format="opus"))
    assert preset.name == "Opus" and not preset.builtin
    assert store.get(preset.id).options.format == "opus"
    store.delete(preset.id)
    assert store.get(preset.id) is None


def test_builtin_cannot_be_deleted(store):
    with pytest.raises(ValueError):
        store.delete("original")


def test_unknown_delete(store):
    with pytest.raises(KeyError):
        store.delete("nope")


def test_empty_name(store):
    with pytest.raises(ValueError):
        store.create("   ", DownloadOptions())


def test_options_validated():
    with pytest.raises(ValidationError):
        DownloadOptions(format="wav")
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.db'` и аналогичные).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/db.py`

```python
"""SQLite приложения: одно соединение на процесс под замком, миграции по версии.

Соединение общее для всех потоков (check_same_thread=False), доступ
сериализуется RLock. Схема меняется только добавлением новой миграции
в конец MIGRATIONS: номер версии хранится в PRAGMA user_version.
"""

from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional

MIGRATIONS: list[str] = [
    """
    CREATE TABLE settings(
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    CREATE TABLE presets(
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        options    TEXT NOT NULL,
        created_at TEXT NOT NULL
    );
    CREATE TABLE jobs(
        id               TEXT PRIMARY KEY,
        created_at       TEXT NOT NULL,
        updated_at       TEXT NOT NULL,
        source_url       TEXT NOT NULL,
        title            TEXT NOT NULL,
        subtitle         TEXT,
        thumbnail        TEXT,
        kind             TEXT NOT NULL,
        mode             TEXT NOT NULL,
        options          TEXT NOT NULL,
        album            TEXT,
        folder           TEXT NOT NULL,
        state            TEXT NOT NULL,
        error            TEXT,
        error_code       TEXT,
        organize_state   TEXT,
        organize_summary TEXT,
        journal          TEXT
    );
    CREATE TABLE job_items(
        id               TEXT PRIMARY KEY,
        job_id           TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        idx              INTEGER NOT NULL,
        url              TEXT NOT NULL,
        extractor        TEXT,
        video_id         TEXT,
        title            TEXT,
        tags             TEXT NOT NULL,
        cover_url        TEXT,
        duration         REAL,
        state            TEXT NOT NULL,
        progress         REAL NOT NULL DEFAULT 0,
        downloaded_bytes INTEGER,
        total_bytes      INTEGER,
        speed            REAL,
        eta              REAL,
        file_path        TEXT,
        final_path       TEXT,
        organize_note    TEXT,
        error            TEXT,
        error_code       TEXT,
        updated_at       TEXT NOT NULL
    );
    CREATE INDEX job_items_job ON job_items(job_id, idx);
    CREATE TABLE archive(
        extractor     TEXT NOT NULL,
        video_id      TEXT NOT NULL,
        item_id       TEXT,
        path          TEXT,
        downloaded_at TEXT NOT NULL,
        PRIMARY KEY(extractor, video_id)
    );
    CREATE TABLE decisions(
        group_id   TEXT PRIMARY KEY,
        job_id     TEXT,
        files      TEXT NOT NULL,
        title      TEXT,
        created_at TEXT NOT NULL,
        state      TEXT NOT NULL
    );
    CREATE TABLE runs(
        journal    TEXT PRIMARY KEY,
        source     TEXT NOT NULL,
        job_id     TEXT,
        title      TEXT,
        root       TEXT,
        created_at TEXT NOT NULL,
        counts     TEXT,
        undone_at  TEXT
    );
    """,
]


class Database:
    """Обёртка над sqlite3 с потокобезопасным доступом."""

    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(path), check_same_thread=False, isolation_level=None)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA foreign_keys=ON")
        self._migrate()

    def _migrate(self) -> None:
        with self._lock:
            version = self._conn.execute("PRAGMA user_version").fetchone()[0]
            for index in range(version, len(MIGRATIONS)):
                self._conn.executescript(
                    "BEGIN;\n" + MIGRATIONS[index] + f"\nPRAGMA user_version = {index + 1};\nCOMMIT;"
                )

    def execute(self, sql: str, params: tuple[Any, ...] | dict[str, Any] = ()) -> sqlite3.Cursor:
        with self._lock:
            return self._conn.execute(sql, params)

    def query(self, sql: str, params: tuple[Any, ...] | dict[str, Any] = ()) -> list[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(sql, params).fetchall()

    def query_one(
        self, sql: str, params: tuple[Any, ...] | dict[str, Any] = ()
    ) -> Optional[sqlite3.Row]:
        with self._lock:
            return self._conn.execute(sql, params).fetchone()

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            self._conn.execute("BEGIN")
            try:
                yield self._conn
            except BaseException:
                self._conn.execute("ROLLBACK")
                raise
            self._conn.execute("COMMIT")

    def close(self) -> None:
        with self._lock:
            self._conn.close()
```

**File:** `backend/mymusic/models.py`

```python
"""Модели, общие для нескольких частей бэкенда."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict

AudioFormat = Literal["original", "mp3", "m4a", "opus", "flac"]


class DownloadOptions(BaseModel):
    """Как качать: формат, качество, обработка. Сеть и cookies в общих настройках."""

    model_config = ConfigDict(extra="forbid")

    format: AudioFormat = "original"
    mp3_quality: Literal["320", "v0"] = "320"
    sponsorblock: bool = True
    split_chapters: bool = False
```

**File:** `backend/mymusic/settings.py`

```python
"""Настройки приложения: модель, хранение в SQLite, проверки путей."""

from __future__ import annotations

import copy
import json
import threading
import tomllib
from pathlib import Path
from typing import Any, Callable, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from .db import Database


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LibrarySettings(_Strict):
    root: Optional[str] = None
    inbox_name: str = Field("_inbox", min_length=1)
    album_dir: str = "{albumartist}/{album} ({year})"
    compilation_dir: str = "Various Artists/{album} ({year})"
    track_file: str = "{track:02d} - {title}"
    multidisc_file: str = "{disc}-{track:02d} - {title}"
    loose_dir: str = "{albumartist}/Singles"
    loose_file: str = "{artist} - {title}"

    def root_path(self) -> Optional[Path]:
        return Path(self.root) if self.root else None

    def inbox_path(self) -> Optional[Path]:
        root = self.root_path()
        return root / self.inbox_name if root else None


Browser = Literal["firefox", "chrome", "edge", "brave", "opera", "vivaldi", "chromium"]


class DownloadSettings(_Strict):
    preset_id: str = "original"
    concurrency: int = Field(3, ge=1, le=8)
    sponsorblock: bool = True
    cookies_browser: Optional[Browser] = None
    cookies_file: Optional[str] = None
    proxy: Optional[str] = None
    rate_limit: Optional[str] = None


class OrganizeSettings(_Strict):
    auto_organize: bool = True
    auto_accept: float = Field(0.85, ge=0.0, le=1.0)
    ask_below: float = Field(0.55, ge=0.0, le=1.0)
    embed_covers: bool = True
    save_cover_file: bool = True
    artist_image: bool = True
    cover_min_size: int = Field(500, ge=100, le=3000)
    cover_max_size: int = Field(1200, ge=300, le=5000)
    use_lastfm: bool = True
    use_fingerprint: bool = True
    contact_email: str = ""

    @model_validator(mode="after")
    def _thresholds(self) -> "OrganizeSettings":
        if self.ask_below > self.auto_accept:
            raise ValueError("ask_below не может быть больше auto_accept")
        return self


class ToolsSettings(_Strict):
    ffmpeg_path: Optional[str] = None
    js_runtime: Optional[Literal["deno", "node", "bun", "quickjs"]] = None
    js_runtime_path: Optional[str] = None
    fpcalc_path: Optional[str] = None
    ytdlp_channel: Literal["stable", "nightly"] = "stable"
    ytdlp_last_check: Optional[str] = None


class AppearanceSettings(_Strict):
    theme: Literal["system", "light", "dark"] = "system"
    accent: Literal["brand", "system"] = "brand"
    sidebar_collapsed: bool = False


class Settings(_Strict):
    onboarded: bool = False
    library: LibrarySettings = Field(default_factory=LibrarySettings)
    download: DownloadSettings = Field(default_factory=DownloadSettings)
    organize: OrganizeSettings = Field(default_factory=OrganizeSettings)
    tools: ToolsSettings = Field(default_factory=ToolsSettings)
    appearance: AppearanceSettings = Field(default_factory=AppearanceSettings)


def deep_merge(base: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """Новый словарь: значения patch поверх base, вложенные словари сливаются."""
    result = copy.deepcopy(base)
    for key, value in patch.items():
        if isinstance(value, dict) and isinstance(result.get(key), dict):
            result[key] = deep_merge(result[key], value)
        else:
            result[key] = value
    return result


def discover_contact_email() -> Optional[str]:
    """Контакт для MusicBrainz из config.toml music-tidy, если он настоящий."""
    try:
        from musictidy.config import PROJECT_ROOT
    except ImportError:
        return None
    try:
        data = tomllib.loads((PROJECT_ROOT / "config.toml").read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError):
        return None
    email = str((data.get("network") or {}).get("contact_email") or "").strip()
    return email if email and not email.endswith("@localhost") else None


def default_settings() -> Settings:
    settings = Settings()
    settings.organize.contact_email = discover_contact_email() or ""
    return settings


class SettingsStore:
    """Настройки в одной JSON-записи таблицы settings с кэшем в памяти."""

    KEY = "settings"

    def __init__(
        self,
        db: Database,
        on_change: Optional[Callable[[Settings], None]] = None,
        defaults_factory: Callable[[], Settings] = default_settings,
    ) -> None:
        self._db = db
        self._on_change = on_change
        self._defaults = defaults_factory
        self._lock = threading.Lock()
        self._cache: Optional[Settings] = None

    def get(self) -> Settings:
        with self._lock:
            if self._cache is None:
                row = self._db.query_one("SELECT value FROM settings WHERE key = ?", (self.KEY,))
                self._cache = self._defaults() if row is None else _tolerant(json.loads(row["value"]))
            return self._cache.model_copy(deep=True)

    def merged(self, patch: dict[str, Any]) -> Settings:
        """Текущие настройки с применённым patch, без сохранения."""
        return Settings.model_validate(deep_merge(self.get().model_dump(), patch))

    def save(self, settings: Settings) -> Settings:
        payload = json.dumps(settings.model_dump(), ensure_ascii=False)
        with self._lock:
            self._db.execute(
                "INSERT INTO settings(key, value) VALUES(?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (self.KEY, payload),
            )
            self._cache = settings.model_copy(deep=True)
        if self._on_change:
            self._on_change(settings.model_copy(deep=True))
        return settings.model_copy(deep=True)

    def update(self, patch: dict[str, Any]) -> Settings:
        return self.save(self.merged(patch))


def _tolerant(stored: dict[str, Any]) -> Settings:
    """Настройки из базы прошлой версии: лишние поля отбрасываются, новые по умолчанию."""
    base = Settings().model_dump()
    try:
        return Settings.model_validate(deep_merge(base, _intersect(base, stored)))
    except ValidationError:
        return Settings()


def _intersect(base: dict[str, Any], stored: dict[str, Any]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in stored.items():
        if key not in base:
            continue
        if isinstance(base[key], dict) and isinstance(value, dict):
            result[key] = _intersect(base[key], value)
        else:
            result[key] = value
    return result


def check_library(settings: Settings) -> Optional[str]:
    """Текст ошибки, если папка библиотеки задана, но её нет."""
    root = settings.library.root_path()
    if root is None:
        return None
    if not root.is_dir():
        return f"Папка библиотеки не найдена: {root}"
    return None


def ensure_inbox(settings: Settings) -> Optional[Path]:
    inbox = settings.library.inbox_path()
    if inbox is None:
        return None
    inbox.mkdir(parents=True, exist_ok=True)
    return inbox


def suggest_library_root() -> Path:
    """Папка Music на одном из дисков, иначе Music в профиле пользователя."""
    candidates = [Path(f"{letter}:\\Music") for letter in "DEFGH"] + [Path.home() / "Music"]
    for candidate in candidates:
        if candidate.is_dir():
            return candidate
    return Path.home() / "Music"
```

**File:** `backend/mymusic/keystore.py`

```python
"""Ключи API: диспетчер учётных данных Windows и импорт из .env music-tidy."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Optional, Protocol

SECRET_NAMES = ("lastfm_api_key", "acoustid_api_key")
ENV_NAMES = {"LASTFM_API_KEY": "lastfm_api_key", "ACOUSTID_API_KEY": "acoustid_api_key"}
SERVICE = "MyMusic"


class SecretStore(Protocol):
    def get(self, name: str) -> Optional[str]: ...

    def set(self, name: str, value: Optional[str]) -> None: ...


class KeyringSecretStore:
    """Ключи в диспетчере учётных данных Windows через keyring."""

    def __init__(self, service: str = SERVICE) -> None:
        self.service = service

    def get(self, name: str) -> Optional[str]:
        import keyring
        from keyring.errors import KeyringError

        try:
            value = keyring.get_password(self.service, name)
        except KeyringError:
            return None
        return value or None

    def set(self, name: str, value: Optional[str]) -> None:
        import keyring
        from keyring.errors import PasswordDeleteError

        if value:
            keyring.set_password(self.service, name, value)
            return
        try:
            keyring.delete_password(self.service, name)
        except (PasswordDeleteError, KeyError):
            pass


class MemorySecretStore:
    """Ключи в памяти: для тестов."""

    def __init__(self, initial: Optional[dict[str, str]] = None) -> None:
        self._data = dict(initial or {})
        self._lock = threading.Lock()

    def get(self, name: str) -> Optional[str]:
        with self._lock:
            return self._data.get(name) or None

    def set(self, name: str, value: Optional[str]) -> None:
        with self._lock:
            if value:
                self._data[name] = value
            else:
                self._data.pop(name, None)


def validate_name(name: str) -> None:
    if name not in SECRET_NAMES:
        raise KeyError(f"неизвестный ключ: {name}")


def secrets_status(store: SecretStore) -> dict[str, bool]:
    return {name: bool(store.get(name)) for name in SECRET_NAMES}


def discover_env_file() -> Optional[Path]:
    """.env проекта music-tidy, если пакет стоит из исходников."""
    try:
        from musictidy.config import PROJECT_ROOT
    except ImportError:
        return None
    path = PROJECT_ROOT / ".env"
    return path if path.is_file() else None


def import_env(store: SecretStore, path: Path) -> list[str]:
    """Переносит непустые ключи из .env в хранилище. Возвращает имена перенесённых."""
    from dotenv import dotenv_values

    values = dotenv_values(path)
    imported: list[str] = []
    for env_name, secret_name in ENV_NAMES.items():
        value = (values.get(env_name) or "").strip()
        if value:
            store.set(secret_name, value)
            imported.append(secret_name)
    return imported
```

**File:** `backend/mymusic/keycheck.py`

```python
"""Проверка ключей Last.fm и AcoustID пробным запросом к их API."""

from __future__ import annotations

from typing import Any, Callable, Optional

import requests

LASTFM_URL = "https://ws.audioscrobbler.com/2.0/"
ACOUSTID_URL = "https://api.acoustid.org/v2/lookup"
# Любой track id AcoustID: важен ответ про ключ, а не про трек.
PROBE_TRACK_ID = "9ff43b6a-4f16-427c-93c2-92307ca505e0"

JsonGetter = Callable[[str, dict[str, Any]], Optional[dict[str, Any]]]


def requests_get_json(url: str, params: dict[str, Any]) -> Optional[dict[str, Any]]:
    """GET с разбором JSON. Код ответа не важен: ошибки ключей приходят телом."""
    try:
        response = requests.get(url, params=params, timeout=15, headers={"User-Agent": "MyMusic"})
        data = response.json()
    except (requests.RequestException, ValueError):
        return None
    return data if isinstance(data, dict) else None


def verify_lastfm(key: Optional[str], get: JsonGetter = requests_get_json) -> str:
    if not key:
        return "missing"
    data = get(LASTFM_URL, {"method": "artist.getinfo", "artist": "Cher", "api_key": key, "format": "json"})
    if data is None:
        return "error"
    # 10: неверный ключ, 26: ключ заблокирован.
    if data.get("error") in (10, 26):
        return "invalid"
    return "ok" if "artist" in data else "error"


def verify_acoustid(key: Optional[str], get: JsonGetter = requests_get_json) -> str:
    if not key:
        return "missing"
    data = get(ACOUSTID_URL, {"client": key, "trackid": PROBE_TRACK_ID})
    if data is None:
        return "error"
    if data.get("status") == "ok":
        return "ok"
    error = data.get("error") or {}
    return "invalid" if error.get("code") == 4 else "error"
```

**File:** `backend/mymusic/presets.py`

```python
"""Пресеты загрузки: встроенные и сохранённые пользователем."""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from .db import Database
from .models import DownloadOptions


class Preset(BaseModel):
    id: str
    name: str
    options: DownloadOptions
    builtin: bool = False


BUILTIN: tuple[Preset, ...] = (
    Preset(id="original", name="Оригинал", options=DownloadOptions(format="original"), builtin=True),
    Preset(id="mp3-320", name="MP3 320", options=DownloadOptions(format="mp3", mp3_quality="320"), builtin=True),
    Preset(id="m4a", name="M4A для Apple", options=DownloadOptions(format="m4a"), builtin=True),
)


class PresetStore:
    def __init__(self, db: Database) -> None:
        self._db = db

    def list(self) -> list[Preset]:
        rows = self._db.query("SELECT id, name, options FROM presets ORDER BY created_at, id")
        custom = [
            Preset(id=row["id"], name=row["name"], options=DownloadOptions.model_validate(json.loads(row["options"])))
            for row in rows
        ]
        return [preset.model_copy(deep=True) for preset in BUILTIN] + custom

    def get(self, preset_id: str) -> Optional[Preset]:
        return next((preset for preset in self.list() if preset.id == preset_id), None)

    def create(self, name: str, options: DownloadOptions) -> Preset:
        clean = name.strip()
        if not clean:
            raise ValueError("у пресета должно быть название")
        preset = Preset(id=uuid.uuid4().hex[:12], name=clean, options=options)
        self._db.execute(
            "INSERT INTO presets(id, name, options, created_at) VALUES(?, ?, ?, ?)",
            (preset.id, preset.name, options.model_dump_json(), datetime.now().isoformat()),
        )
        return preset

    def delete(self, preset_id: str) -> None:
        if any(preset.id == preset_id for preset in BUILTIN):
            raise ValueError("встроенный пресет удалить нельзя")
        cursor = self._db.execute("DELETE FROM presets WHERE id = ?", (preset_id,))
        if cursor.rowcount == 0:
            raise KeyError(preset_id)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic backend/tests
git commit -m "Add database, settings, key store and download presets"
```

---

### Task 3: Шина событий

**Files:**
- Create: `backend/mymusic/events.py`
- Test: `backend/tests/test_events.py`

**Interfaces:**
- Produces: `EventBus(throttle_interval=0.25)`: `bind(loop)`, `add_listener(fn)`, `publish(type_, data, *, supersede=None)`, `publish_throttled(key, type_, data)`, `subscribe() -> asyncio.Queue`, `unsubscribe(queue)`, `close()`. Сообщение: `{"type": str, "data": dict, "ts": float}`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_events.py`

```python
"""Шина событий."""

from __future__ import annotations

import asyncio
import threading
import time

from mymusic.events import EventBus


def test_publish_reaches_subscriber_from_thread():
    bus = EventBus()

    async def scenario():
        bus.bind(asyncio.get_running_loop())
        queue = bus.subscribe()
        threading.Thread(target=bus.publish, args=("job", {"id": 1})).start()
        return await asyncio.wait_for(queue.get(), 2)

    message = asyncio.run(scenario())
    assert message["type"] == "job"
    assert message["data"] == {"id": 1}
    assert isinstance(message["ts"], float)


def test_unsubscribed_queue_gets_nothing():
    bus = EventBus()

    async def scenario():
        bus.bind(asyncio.get_running_loop())
        queue = bus.subscribe()
        bus.unsubscribe(queue)
        bus.publish("job", {})
        await asyncio.sleep(0.05)
        return queue.qsize()

    assert asyncio.run(scenario()) == 0


def test_listener_called_without_loop():
    bus = EventBus()
    seen = []
    bus.add_listener(seen.append)
    bus.publish("x", {"a": 1})
    assert seen[0]["data"] == {"a": 1}


def test_throttled_keeps_first_and_last():
    bus = EventBus(throttle_interval=0.05)
    seen = []
    bus.add_listener(seen.append)
    for index in range(10):
        bus.publish_throttled("item-1", "progress", {"p": index})
    time.sleep(0.2)
    values = [message["data"]["p"] for message in seen]
    assert values[0] == 0
    assert values[-1] == 9
    assert len(values) <= 3


def test_supersede_drops_pending():
    bus = EventBus(throttle_interval=0.05)
    seen = []
    bus.add_listener(seen.append)
    bus.publish_throttled("k", "progress", {"p": 1})
    bus.publish_throttled("k", "progress", {"p": 2})
    bus.publish("item", {"state": "done"}, supersede="k")
    time.sleep(0.15)
    assert [message["type"] for message in seen] == ["progress", "item"]


def test_failing_listener_does_not_break_others():
    bus = EventBus()
    seen = []

    def broken(message):
        raise RuntimeError("boom")

    bus.add_listener(broken)
    bus.add_listener(seen.append)
    bus.publish("x", {})
    assert len(seen) == 1
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_events.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.events'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/events.py`

```python
"""Шина событий: потоки публикуют, клиенты WebSocket получают.

Публиковать можно из любого потока: доставка в asyncio-очереди подписчиков
идёт через call_soon_threadsafe цикла сервера. Частые события (прогресс)
прореживаются по ключу: не чаще interval, последнее значение не теряется.
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from typing import Any, Callable, Optional

log = logging.getLogger("mymusic.events")

Message = dict[str, Any]
# Медленный клиент не должен копить память сервера бесконечно.
QUEUE_LIMIT = 1000


class EventBus:
    def __init__(self, throttle_interval: float = 0.25) -> None:
        self.interval = throttle_interval
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._queues: set[asyncio.Queue] = set()
        self._listeners: list[Callable[[Message], None]] = []
        self._lock = threading.Lock()
        self._pending: dict[str, tuple[str, dict[str, Any]]] = {}
        self._last_sent: dict[str, float] = {}
        self._timers: dict[str, threading.Timer] = {}

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def add_listener(self, listener: Callable[[Message], None]) -> None:
        """Синхронный слушатель в потоке публикации: для тестов и внутренних нужд."""
        self._listeners.append(listener)

    def publish(self, type_: str, data: dict[str, Any], *, supersede: Optional[str] = None) -> None:
        """Событие сразу. supersede отменяет ждущее прореженное событие с этим ключом."""
        if supersede is not None:
            with self._lock:
                timer = self._timers.pop(supersede, None)
                self._pending.pop(supersede, None)
                self._last_sent.pop(supersede, None)
            if timer:
                timer.cancel()
        self._deliver({"type": type_, "data": data, "ts": time.time()})

    def publish_throttled(self, key: str, type_: str, data: dict[str, Any]) -> None:
        now = time.monotonic()
        with self._lock:
            last = self._last_sent.get(key)
            if key not in self._timers and (last is None or now - last >= self.interval):
                self._last_sent[key] = now
                send_now = True
            else:
                send_now = False
                self._pending[key] = (type_, data)
                if key not in self._timers:
                    delay = max(0.0, self.interval - (now - (last if last is not None else now)))
                    timer = threading.Timer(delay, self._flush, args=(key,))
                    timer.daemon = True
                    self._timers[key] = timer
                    timer.start()
        if send_now:
            self._deliver({"type": type_, "data": data, "ts": time.time()})

    def _flush(self, key: str) -> None:
        with self._lock:
            self._timers.pop(key, None)
            pending = self._pending.pop(key, None)
            if pending:
                self._last_sent[key] = time.monotonic()
        if pending:
            type_, data = pending
            self._deliver({"type": type_, "data": data, "ts": time.time()})

    def _deliver(self, message: Message) -> None:
        for listener in list(self._listeners):
            try:
                listener(message)
            except Exception:  # noqa: BLE001
                log.exception("слушатель события упал")
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            loop.call_soon_threadsafe(self._fanout, message)
        except RuntimeError:
            # Цикл уже остановлен: сервер завершается.
            pass

    def _fanout(self, message: Message) -> None:
        for queue in list(self._queues):
            if queue.qsize() < QUEUE_LIMIT:
                queue.put_nowait(message)

    def subscribe(self) -> asyncio.Queue:
        """Вызывать из потока цикла событий."""
        queue: asyncio.Queue = asyncio.Queue()
        self._queues.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue) -> None:
        self._queues.discard(queue)

    def close(self) -> None:
        with self._lock:
            timers = list(self._timers.values())
            self._timers.clear()
            self._pending.clear()
        for timer in timers:
            timer.cancel()
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/events.py backend/tests/test_events.py
git commit -m "Add thread-safe event bus with throttling"
```

---

### Task 4: Внешние программы: поиск и установка

**Files:**
- Create: `backend/mymusic/tools/__init__.py`, `backend/mymusic/tools/process.py`, `backend/mymusic/tools/locate.py`, `backend/mymusic/tools/install.py`, `backend/mymusic/tools/service.py`
- Test: `backend/tests/test_tools.py`

**Interfaces:**
- Consumes: `SettingsStore` (Task 2), `EventBus` (Task 3), `AppPaths` (Task 1).
- Produces:
  - `run_text(cmd, timeout=10) -> str | None` (первая непустая строка вывода).
  - `ToolStatus(name, found, path, version, source, detail, installable)` с `to_dict()`; `find_ffmpeg(configured, tools_dir, which, version_of)`, `find_js_runtime(preferred, configured, tools_dir, which, version_of)` (`detail` = `deno | node | bun | quickjs`), `find_fpcalc(configured, tools_dir, extra_dirs, which, version_of)`.
  - `download(url, dest, progress) -> Path`, `extract(archive, wanted) -> dict`, `InstallError`, `DENO_URL`, `FFMPEG_URL`, `fpcalc_url()`.
  - `TOOL_NAMES = ("ffmpeg", "js_runtime", "fpcalc")`; `ToolsService(paths, settings, bus, which, version_of, downloader)`: `status(name)`, `statuses()`, `installing()`, `install(name) -> Thread | None`, `ffmpeg_location() -> str | None`, `js_runtimes() -> dict`, `fpcalc_path() -> str | None`. Событие `tool_install` с `state`: `started | downloading | done | error`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_tools.py`

```python
"""Поиск и установка внешних программ."""

from __future__ import annotations

import zipfile
from pathlib import Path

import pytest

from mymusic.db import Database
from mymusic.events import EventBus
from mymusic.settings import Settings, SettingsStore
from mymusic.tools.install import InstallError, extract
from mymusic.tools.locate import find_ffmpeg, find_fpcalc, find_js_runtime
from mymusic.tools.process import run_text
from mymusic.tools.service import ToolsService


def touch(path: Path) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"exe")
    return str(path)


def nothing(name):
    return None


def make_zip(path: Path, members: dict[str, bytes]) -> None:
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in members.items():
            archive.writestr(name, data)


def test_run_text_returns_first_line():
    import sys

    assert run_text([sys.executable, "-c", "print(); print('hello')"]) == "hello"
    assert run_text(["definitely-not-a-program-xyz"]) is None


class TestFfmpeg:
    def test_settings_path_wins(self, tmp_path):
        configured = touch(tmp_path / "custom" / "ffmpeg.exe")
        touch(tmp_path / "custom" / "ffprobe.exe")
        touch(tmp_path / "tools" / "ffmpeg" / "bin" / "ffmpeg.exe")
        status = find_ffmpeg(configured, tmp_path / "tools", nothing,
                             lambda cmd: "ffmpeg version 7.1-full_build Copyright")
        assert (status.found, status.path, status.source) == (True, configured, "settings")
        assert status.version == "7.1-full_build"
        assert status.detail is None

    def test_tools_dir_then_path(self, tmp_path):
        touch(tmp_path / "tools" / "ffmpeg" / "bin" / "ffmpeg.exe")
        status = find_ffmpeg(None, tmp_path / "tools", nothing, lambda cmd: None)
        assert status.source == "tools"
        assert status.detail == "рядом нет ffprobe"
        on_path = touch(tmp_path / "sys" / "ffmpeg.exe")
        status = find_ffmpeg(None, tmp_path / "empty", lambda name: on_path, lambda cmd: None)
        assert status.source == "path"

    def test_not_found(self, tmp_path):
        assert find_ffmpeg(None, tmp_path, nothing, lambda cmd: None).found is False


class TestJsRuntime:
    def test_node_from_path(self, tmp_path):
        node = touch(tmp_path / "node.exe")
        status = find_js_runtime(None, None, tmp_path / "tools",
                                 lambda name: node if name == "node" else None,
                                 lambda cmd: "v22.19.0")
        assert (status.detail, status.version, status.source) == ("node", "22.19.0", "path")

    def test_local_deno_preferred(self, tmp_path):
        node = touch(tmp_path / "node.exe")
        touch(tmp_path / "tools" / "deno" / "deno.exe")
        status = find_js_runtime(None, None, tmp_path / "tools",
                                 lambda name: node if name == "node" else None,
                                 lambda cmd: "deno 2.4.0 (stable)")
        assert (status.detail, status.source, status.version) == ("deno", "tools", "2.4.0")

    def test_preferred_runtime(self, tmp_path):
        found = {"node": touch(tmp_path / "node.exe"), "bun": touch(tmp_path / "bun.exe")}
        status = find_js_runtime("bun", None, tmp_path / "tools", found.get, lambda cmd: "1.2.3")
        assert status.detail == "bun"

    def test_configured_path(self, tmp_path):
        custom = touch(tmp_path / "x" / "node.exe")
        status = find_js_runtime(None, custom, tmp_path / "tools", nothing, lambda cmd: "v20.0.0")
        assert (status.detail, status.source) == ("node", "settings")

    def test_nothing(self, tmp_path):
        assert find_js_runtime(None, None, tmp_path, nothing, lambda cmd: None).found is False


def test_fpcalc_from_music_files_app(tmp_path):
    legacy = tmp_path / "legacy"
    touch(legacy / "fpcalc.exe")
    status = find_fpcalc(None, tmp_path / "tools", [legacy], nothing, lambda cmd: "fpcalc version 1.5.1")
    assert (status.source, status.version) == ("music-files-app", "1.5.1")


class TestExtract:
    def test_by_basename(self, tmp_path):
        archive = tmp_path / "a.zip"
        make_zip(archive, {"pkg/bin/ffmpeg.exe": b"f", "pkg/bin/ffprobe.exe": b"p", "pkg/doc.txt": b"d"})
        found = extract(archive, {"ffmpeg.exe": tmp_path / "o" / "ffmpeg.exe",
                                  "ffprobe.exe": tmp_path / "o" / "ffprobe.exe"})
        assert len(found) == 2
        assert (tmp_path / "o" / "ffmpeg.exe").read_bytes() == b"f"

    def test_missing_member(self, tmp_path):
        archive = tmp_path / "a.zip"
        make_zip(archive, {"x.txt": b"x"})
        with pytest.raises(InstallError):
            extract(archive, {"deno.exe": tmp_path / "deno.exe"})


class TestService:
    def make(self, paths, tmp_path, downloader, version="deno 2.4.0"):
        db = Database(tmp_path / "app.db")
        settings = SettingsStore(db, defaults_factory=Settings)
        bus = EventBus()
        events = []
        bus.add_listener(events.append)
        service = ToolsService(paths, settings, bus, which=nothing,
                               version_of=lambda cmd: version, downloader=downloader)
        return service, settings, events

    def test_install_deno(self, paths, tmp_path):
        def fake_download(url, dest, progress):
            make_zip(dest, {"deno-x/deno.exe": b"deno"})
            progress(4, 4)
            return dest

        service, _, events = self.make(paths, tmp_path, fake_download)
        thread = service.install("js_runtime")
        thread.join(5)
        assert (paths.tools / "deno" / "deno.exe").read_bytes() == b"deno"
        assert events[-1]["data"]["state"] == "done"
        assert service.js_runtimes() == {"deno": {"path": str(paths.tools / "deno" / "deno.exe")}}
        assert not list(paths.tools.glob("*.zip"))
        assert service.installing() == set()

    def test_install_error_reported(self, paths, tmp_path):
        def failing(url, dest, progress):
            raise InstallError("нет сети")

        service, _, events = self.make(paths, tmp_path, failing)
        service.install("ffmpeg").join(5)
        assert events[-1]["data"] == {"name": "ffmpeg", "state": "error", "message": "нет сети"}

    def test_settings_path_used(self, paths, tmp_path):
        service, settings, _ = self.make(paths, tmp_path, None, version="ffmpeg version 7.1")
        ffmpeg = touch(tmp_path / "ff" / "ffmpeg.exe")
        settings.update({"tools": {"ffmpeg_path": ffmpeg}})
        assert service.ffmpeg_location() == str(tmp_path / "ff")

    def test_unknown_tool(self, paths, tmp_path):
        service, _, _ = self.make(paths, tmp_path, None)
        with pytest.raises(KeyError):
            service.install("nope")
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_tools.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.tools'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/tools/__init__.py`

```python
"""Внешние программы: ffmpeg, JS-рантайм для YouTube, fpcalc."""
```

**File:** `backend/mymusic/tools/process.py`

```python
"""Запуск внешних программ без мигающих консолей."""

from __future__ import annotations

import subprocess
import sys
from typing import Optional

NO_WINDOW = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0


def run_text(cmd: list[str], timeout: float = 10) -> Optional[str]:
    """Первая непустая строка вывода команды или None при любой ошибке."""
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            creationflags=NO_WINDOW,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    for line in (result.stdout or result.stderr or "").splitlines():
        if line.strip():
            return line.strip()
    return None
```

**File:** `backend/mymusic/tools/locate.py`

```python
"""Поиск внешних программ: путь из настроек, папка приложения, PATH."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Callable, Iterable, Optional

Which = Callable[[str], Optional[str]]
VersionOf = Callable[[list[str]], Optional[str]]

JS_ORDER = ("deno", "node", "bun")


@dataclass
class ToolStatus:
    name: str
    found: bool
    path: Optional[str] = None
    version: Optional[str] = None
    source: Optional[str] = None
    detail: Optional[str] = None
    installable: bool = True

    def to_dict(self) -> dict:
        return asdict(self)


def _first_existing(candidates: Iterable[tuple[Optional[str], str]]) -> tuple[Optional[Path], Optional[str]]:
    for raw, source in candidates:
        if raw and Path(raw).is_file():
            return Path(raw), source
    return None, None


def find_ffmpeg(configured: Optional[str], tools_dir: Path, which: Which, version_of: VersionOf) -> ToolStatus:
    path, source = _first_existing([
        (configured, "settings"),
        (str(tools_dir / "ffmpeg" / "bin" / "ffmpeg.exe"), "tools"),
        (which("ffmpeg"), "path"),
    ])
    if path is None:
        return ToolStatus("ffmpeg", False)
    found = re.search(r"ffmpeg version (\S+)", version_of([str(path), "-version"]) or "")
    probe_name = "ffprobe.exe" if path.suffix.lower() == ".exe" else "ffprobe"
    detail = None if path.with_name(probe_name).is_file() else "рядом нет ffprobe"
    return ToolStatus("ffmpeg", True, str(path), found.group(1) if found else None, source, detail)


def _runtime_name(path: str) -> str:
    stem = Path(path).stem.lower()
    if stem in ("qjs", "quickjs"):
        return "quickjs"
    return stem if stem in JS_ORDER else "deno"


def _semver(line: Optional[str]) -> Optional[str]:
    found = re.search(r"(\d+\.\d+\.\d+)", line or "")
    return found.group(1) if found else None


def find_js_runtime(
    preferred: Optional[str],
    configured: Optional[str],
    tools_dir: Path,
    which: Which,
    version_of: VersionOf,
) -> ToolStatus:
    """JS-рантайм для yt-dlp: настройки, Deno приложения, затем deno, node, bun в PATH."""
    candidates: list[tuple[Optional[str], str, str]] = []
    if configured:
        candidates.append((configured, "settings", preferred or _runtime_name(configured)))
    order = list(JS_ORDER)
    if preferred in order:
        order.remove(preferred)
        order.insert(0, preferred)
    elif preferred:
        order.insert(0, preferred)
    for name in order:
        if name == "deno":
            candidates.append((str(tools_dir / "deno" / "deno.exe"), "tools", "deno"))
        candidates.append((which(name), "path", name))
    for raw, source, name in candidates:
        if raw and Path(raw).is_file():
            version = _semver(version_of([raw, "--version"]))
            return ToolStatus("js_runtime", True, raw, version, source, name)
    return ToolStatus("js_runtime", False)


def find_fpcalc(
    configured: Optional[str],
    tools_dir: Path,
    extra_dirs: Iterable[Path],
    which: Which,
    version_of: VersionOf,
) -> ToolStatus:
    candidates: list[tuple[Optional[str], str]] = [
        (configured, "settings"),
        (str(tools_dir / "fpcalc.exe"), "tools"),
    ]
    candidates += [(str(Path(folder) / "fpcalc.exe"), "music-files-app") for folder in extra_dirs]
    candidates.append((which("fpcalc"), "path"))
    path, source = _first_existing(candidates)
    if path is None:
        return ToolStatus("fpcalc", False)
    version = _semver(version_of([str(path), "-version"]))
    return ToolStatus("fpcalc", True, str(path), version, source)
```

**File:** `backend/mymusic/tools/install.py`

```python
"""Скачивание инструментов с официальных релизов GitHub."""

from __future__ import annotations

import shutil
import zipfile
from pathlib import Path
from typing import Callable, Optional

import requests

DENO_URL = "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip"
FFMPEG_URL = (
    "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/"
    "ffmpeg-master-latest-win64-gpl.zip"
)

Progress = Callable[[int, Optional[int]], None]


class InstallError(Exception):
    """Инструмент не удалось скачать или распаковать."""


def fpcalc_url() -> str:
    from musictidy.fingerprint import RELEASE_URL

    return RELEASE_URL.format(platform="windows-x86_64")


def download(url: str, dest: Path, progress: Optional[Progress] = None) -> Path:
    """Скачивает файл потоком во временный .part и переименовывает по готовности."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    partial = dest.with_name(dest.name + ".part")
    try:
        with requests.get(url, stream=True, timeout=(10, 60), headers={"User-Agent": "MyMusic"}) as response:
            if response.status_code != 200:
                raise InstallError(f"{url}: HTTP {response.status_code}")
            total = int(response.headers.get("Content-Length") or 0) or None
            done = 0
            with open(partial, "wb") as handle:
                for block in response.iter_content(1 << 16):
                    if not block:
                        continue
                    handle.write(block)
                    done += len(block)
                    if progress:
                        progress(done, total)
        partial.replace(dest)
    except requests.RequestException as exc:
        raise InstallError(f"не удалось скачать {url}: {exc}") from exc
    finally:
        partial.unlink(missing_ok=True)
    return dest


def extract(archive: Path, wanted: dict[str, Path]) -> dict[str, Path]:
    """Достаёт из zip файлы по имени без учёта папок и регистра.

    Целевые пути задаёт вызывающий, поэтому путь внутри архива не может
    увести запись за пределы папки инструментов.
    """
    found: dict[str, Path] = {}
    try:
        with zipfile.ZipFile(archive) as bundle:
            for member in bundle.infolist():
                if member.is_dir():
                    continue
                name = Path(member.filename).name.lower()
                if name in wanted and name not in found:
                    target = wanted[name]
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with bundle.open(member) as source, open(target, "wb") as sink:
                        shutil.copyfileobj(source, sink)
                    found[name] = target
    except zipfile.BadZipFile as exc:
        raise InstallError(f"архив повреждён: {exc}") from exc
    missing = sorted(set(wanted) - set(found))
    if missing:
        raise InstallError("в архиве нет: " + ", ".join(missing))
    return found
```

**File:** `backend/mymusic/tools/service.py`

```python
"""Статус и установка внешних программ."""

from __future__ import annotations

import logging
import shutil
import threading
from pathlib import Path
from typing import Callable, Optional

from ..events import EventBus
from ..paths import AppPaths
from ..settings import SettingsStore
from .install import DENO_URL, FFMPEG_URL, InstallError, download, extract, fpcalc_url
from .locate import ToolStatus, VersionOf, Which, find_ffmpeg, find_fpcalc, find_js_runtime
from .process import run_text

log = logging.getLogger("mymusic.tools")

TOOL_NAMES = ("ffmpeg", "js_runtime", "fpcalc")
Downloader = Callable[..., Path]


def _musictidy_bin() -> list[Path]:
    """Папка bin проекта music-tidy: там уже может лежать fpcalc."""
    try:
        from musictidy.config import PROJECT_ROOT
    except ImportError:
        return []
    folder = PROJECT_ROOT / "bin"
    return [folder] if folder.is_dir() else []


class ToolsService:
    def __init__(
        self,
        paths: AppPaths,
        settings: SettingsStore,
        bus: EventBus,
        which: Which = shutil.which,
        version_of: VersionOf = run_text,
        downloader: Optional[Downloader] = download,
    ) -> None:
        self.paths = paths
        self.settings = settings
        self.bus = bus
        self.which = which
        self.version_of = version_of
        self.downloader = downloader
        self._installing: set[str] = set()
        self._lock = threading.Lock()

    def status(self, name: str) -> ToolStatus:
        tools = self.settings.get().tools
        if name == "ffmpeg":
            return find_ffmpeg(tools.ffmpeg_path, self.paths.tools, self.which, self.version_of)
        if name == "js_runtime":
            return find_js_runtime(tools.js_runtime, tools.js_runtime_path, self.paths.tools,
                                   self.which, self.version_of)
        if name == "fpcalc":
            return find_fpcalc(tools.fpcalc_path, self.paths.tools, _musictidy_bin(),
                               self.which, self.version_of)
        raise KeyError(name)

    def statuses(self) -> list[ToolStatus]:
        return [self.status(name) for name in TOOL_NAMES]

    def installing(self) -> set[str]:
        with self._lock:
            return set(self._installing)

    def install(self, name: str) -> Optional[threading.Thread]:
        """Запускает установку в фоне. None, если она уже идёт."""
        if name not in TOOL_NAMES:
            raise KeyError(name)
        with self._lock:
            if name in self._installing:
                return None
            self._installing.add(name)
        thread = threading.Thread(target=self._install, args=(name,), name=f"install-{name}", daemon=True)
        thread.start()
        return thread

    def _spec(self, name: str) -> tuple[str, dict[str, Path]]:
        tools = self.paths.tools
        if name == "ffmpeg":
            folder = tools / "ffmpeg" / "bin"
            return FFMPEG_URL, {"ffmpeg.exe": folder / "ffmpeg.exe", "ffprobe.exe": folder / "ffprobe.exe"}
        if name == "js_runtime":
            return DENO_URL, {"deno.exe": tools / "deno" / "deno.exe"}
        return fpcalc_url(), {"fpcalc.exe": tools / "fpcalc.exe"}

    def _install(self, name: str) -> None:
        url, wanted = self._spec(name)
        archive = self.paths.tools / f".{name}-download.zip"
        key = f"tool-install:{name}"

        def progress(done: int, total: Optional[int]) -> None:
            self.bus.publish_throttled(
                key, "tool_install", {"name": name, "state": "downloading", "done": done, "total": total}
            )

        try:
            self.bus.publish("tool_install", {"name": name, "state": "started"})
            self.downloader(url, archive, progress)
            extract(archive, wanted)
            status = self.status(name)
            self.bus.publish("tool_install", {"name": name, "state": "done", "status": status.to_dict()},
                             supersede=key)
        except (InstallError, OSError) as exc:
            log.warning("установка %s не удалась: %s", name, exc)
            self.bus.publish("tool_install", {"name": name, "state": "error", "message": str(exc)},
                             supersede=key)
        finally:
            archive.unlink(missing_ok=True)
            with self._lock:
                self._installing.discard(name)

    def ffmpeg_location(self) -> Optional[str]:
        status = self.status("ffmpeg")
        return str(Path(status.path).parent) if status.found and status.path else None

    def js_runtimes(self) -> dict[str, dict[str, str]]:
        """Значение опции js_runtimes для yt-dlp."""
        status = self.status("js_runtime")
        if status.found and status.detail and status.path:
            return {status.detail: {"path": status.path}}
        return {}

    def fpcalc_path(self) -> Optional[str]:
        status = self.status("fpcalc")
        return status.path if status.found else None
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/tools backend/tests/test_tools.py
git commit -m "Add discovery and installation of ffmpeg, JS runtime and fpcalc"
```

---

### Task 5: Обновляемый yt-dlp

**Files:**
- Create: `backend/mymusic/ytdlp_runtime.py`, `backend/tests/fakes.py`
- Test: `backend/tests/test_ytdlp_runtime.py`

**Interfaces:**
- Produces: `PACKAGES`, `UpdateError`, `UpdateInfo(current, latest, available, channel).to_dict()`; `RuntimePackages(root, fetch_json, fetch_bytes)`: `pointer()`, `active_dir()`, `activate() -> Path | None`, `latest(name, channel) -> (version, {url, sha256, filename})`, `check(channel, current) -> UpdateInfo`, `install(channel) -> dict[str, str]`; `loaded_versions() -> {"yt-dlp", "yt-dlp-ejs"}`; `runtime_info(runtime, channel) -> dict` с ключами `version, ejs_version, channel, installed, pending_restart`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/fakes.py`

```python
"""Подделки внешних сервисов для тестов."""

from __future__ import annotations

import hashlib
import io
import zipfile


def make_wheel(package: str, version: str, extra: dict[str, str] | None = None) -> bytes:
    module = package.replace("-", "_")
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(f"{module}/__init__.py", f"__version__ = '{version}'\n")
        archive.writestr(
            f"{module}-{version}.dist-info/METADATA",
            f"Metadata-Version: 2.1\nName: {package}\nVersion: {version}\n",
        )
        for name, text in (extra or {}).items():
            archive.writestr(name, text)
    return buffer.getvalue()


class FakePyPI:
    """Отвечает как JSON API PyPI по заранее заданным колёсам."""

    def __init__(self, releases: dict[str, dict[str, bytes]]) -> None:
        self.releases = releases
        self.corrupt = False

    def fetch_json(self, url: str) -> dict:
        name = url.split("/pypi/")[1].split("/")[0]
        files = {}
        for version, blob in self.releases[name].items():
            files[version] = [{
                "filename": f"{name.replace('-', '_')}-{version}-py3-none-any.whl",
                "url": f"https://files.example/{name}/{version}",
                "digests": {"sha256": hashlib.sha256(blob).hexdigest()},
                "yanked": False,
            }]
        return {"info": {"name": name}, "releases": files}

    def fetch_bytes(self, url: str) -> bytes:
        name, version = url.rsplit("/", 2)[-2:]
        blob = self.releases[name][version]
        return blob + b"tampered" if self.corrupt else blob
```

**File:** `backend/tests/test_ytdlp_runtime.py`

```python
"""Обновляемые пакеты yt-dlp."""

from __future__ import annotations

import sys

import pytest
from fakes import FakePyPI, make_wheel

from mymusic.ytdlp_runtime import RuntimePackages, UpdateError, runtime_info

STABLE = "2099.1.1"
NIGHTLY = "2099.2.1.120000.dev0"


def pypi(extra_ytdlp: dict[str, bytes] | None = None) -> FakePyPI:
    ytdlp = {STABLE: make_wheel("yt-dlp", STABLE), NIGHTLY: make_wheel("yt-dlp", NIGHTLY)}
    ytdlp.update(extra_ytdlp or {})
    return FakePyPI({"yt-dlp": ytdlp, "yt-dlp-ejs": {"0.9.0": make_wheel("yt-dlp-ejs", "0.9.0")}})


@pytest.fixture()
def clean_sys_path():
    saved = list(sys.path)
    yield
    sys.path[:] = saved


def runtime(tmp_path, fake: FakePyPI) -> RuntimePackages:
    return RuntimePackages(tmp_path / "packages", fetch_json=fake.fetch_json, fetch_bytes=fake.fetch_bytes)


def test_latest_stable_skips_prerelease(tmp_path):
    packages = runtime(tmp_path, pypi())
    assert packages.latest("yt-dlp", "stable")[0] == STABLE
    assert packages.latest("yt-dlp", "nightly")[0] == NIGHTLY
    assert packages.latest("yt-dlp-ejs", "nightly")[0] == "0.9.0"


def test_check(tmp_path):
    packages = runtime(tmp_path, pypi())
    info = packages.check("stable", "2026.08.19")
    assert info.to_dict() == {"current": "2026.08.19", "latest": STABLE, "available": True, "channel": "stable"}
    assert packages.check("stable", STABLE).available is False


def test_install_and_activate(tmp_path, clean_sys_path):
    packages = runtime(tmp_path, pypi())
    assert packages.activate() is None
    versions = packages.install("stable")
    assert versions == {"yt-dlp": STABLE, "yt-dlp-ejs": "0.9.0"}
    folder = packages.active_dir()
    assert (folder / "yt_dlp" / "__init__.py").exists()
    assert (folder / "yt_dlp_ejs" / "__init__.py").exists()
    assert packages.activate() == folder
    assert sys.path[0] == str(folder)


def test_checksum_mismatch_keeps_pointer(tmp_path):
    fake = pypi()
    fake.corrupt = True
    packages = runtime(tmp_path, fake)
    with pytest.raises(UpdateError):
        packages.install("stable")
    assert packages.pointer() is None
    assert not [p for p in (tmp_path / "packages").iterdir() if p.is_dir()]


def test_zip_slip_rejected(tmp_path):
    evil = make_wheel("yt-dlp", "2100.1.1", extra={"../evil.py": "x = 1"})
    packages = runtime(tmp_path, pypi({"2100.1.1": evil}))
    with pytest.raises(UpdateError):
        packages.install("stable")
    assert packages.pointer() is None
    assert not (tmp_path / "evil.py").exists()


def test_prune_keeps_current_and_previous(tmp_path):
    packages = runtime(tmp_path, pypi())
    for _ in range(3):
        packages.install("stable")
    sets = [p for p in (tmp_path / "packages").iterdir() if p.is_dir() and p.name.startswith("set-")]
    assert len(sets) == 2


def test_runtime_info_pending_restart(tmp_path):
    packages = runtime(tmp_path, pypi())
    packages.install("stable")
    info = runtime_info(packages, "stable")
    assert info["installed"] == STABLE
    assert info["pending_restart"] is True
    assert info["version"]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_ytdlp_runtime.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.ytdlp_runtime'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/ytdlp_runtime.py`

```python
"""Обновляемый yt-dlp: пакеты с PyPI в папке данных приложения.

YouTube регулярно ломает загрузку, и исправление выходит новой версией
yt-dlp. Ждать новой сборки приложения ради этого нельзя, поэтому
yt-dlp и yt-dlp-ejs ставятся в отдельную папку, которая стоит в sys.path
первой. activate() вызывается до первого импорта yt_dlp.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import shutil
import sys
import zipfile
from dataclasses import asdict, dataclass
from datetime import datetime
from importlib import metadata
from pathlib import Path
from typing import Any, Callable, Optional

import requests
from packaging.version import InvalidVersion, Version

PACKAGES = ("yt-dlp", "yt-dlp-ejs")
PYPI_JSON = "https://pypi.org/pypi/{name}/json"
POINTER = "current.json"


class UpdateError(Exception):
    """Обновление не удалось: ничего не изменено."""


def _fetch_json(url: str) -> dict[str, Any]:
    response = requests.get(url, timeout=20, headers={"User-Agent": "MyMusic"})
    response.raise_for_status()
    return response.json()


def _fetch_bytes(url: str) -> bytes:
    response = requests.get(url, timeout=120, headers={"User-Agent": "MyMusic"})
    response.raise_for_status()
    return response.content


@dataclass
class UpdateInfo:
    current: Optional[str]
    latest: Optional[str]
    available: bool
    channel: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class RuntimePackages:
    def __init__(
        self,
        root: Path,
        fetch_json: Callable[[str], dict[str, Any]] = _fetch_json,
        fetch_bytes: Callable[[str], bytes] = _fetch_bytes,
    ) -> None:
        self.root = root
        self.fetch_json = fetch_json
        self.fetch_bytes = fetch_bytes

    # --- Активная версия ---------------------------------------------------

    def pointer(self) -> Optional[dict[str, Any]]:
        try:
            return json.loads((self.root / POINTER).read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None

    def active_dir(self) -> Optional[Path]:
        data = self.pointer()
        if not data or not data.get("dir"):
            return None
        folder = self.root / data["dir"]
        return folder if folder.is_dir() else None

    def activate(self) -> Optional[Path]:
        """Ставит папку активной версии первой в sys.path."""
        folder = self.active_dir()
        if folder is None:
            return None
        text = str(folder)
        if text in sys.path:
            sys.path.remove(text)
        sys.path.insert(0, text)
        return folder

    # --- PyPI --------------------------------------------------------------

    def latest(self, name: str, channel: str) -> tuple[str, dict[str, str]]:
        data = self.fetch_json(PYPI_JSON.format(name=name))
        # Ночные сборки есть только у yt-dlp; у yt-dlp-ejs берём стабильную.
        allow_pre = channel == "nightly" and name == "yt-dlp"
        best: Optional[tuple[Version, str, dict[str, Any]]] = None
        for raw, files in (data.get("releases") or {}).items():
            try:
                version = Version(raw)
            except InvalidVersion:
                continue
            if version.is_prerelease and not allow_pre:
                continue
            wheel = next(
                (f for f in files or []
                 if str(f.get("filename", "")).endswith("-py3-none-any.whl") and not f.get("yanked")),
                None,
            )
            if wheel and (best is None or version > best[0]):
                best = (version, raw, wheel)
        if best is None:
            raise UpdateError(f"на PyPI нет подходящего колеса {name}")
        _, raw, wheel = best
        return raw, {"url": wheel["url"], "sha256": wheel["digests"]["sha256"], "filename": wheel["filename"]}

    def check(self, channel: str, current: Optional[str]) -> UpdateInfo:
        latest, _ = self.latest("yt-dlp", channel)
        available = current is None or _newer(latest, current)
        return UpdateInfo(current, latest, available, channel)

    def install(self, channel: str) -> dict[str, str]:
        """Ставит свежие yt-dlp и yt-dlp-ejs в новую папку и переключает указатель."""
        self.root.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        staging = self.root / f".staging-{stamp}"
        target = self.root / f"set-{stamp}"
        staging.mkdir(parents=True)
        versions: dict[str, str] = {}
        try:
            for name in PACKAGES:
                version, wheel = self.latest(name, channel)
                blob = self.fetch_bytes(wheel["url"])
                if hashlib.sha256(blob).hexdigest() != wheel["sha256"]:
                    raise UpdateError(f"{wheel['filename']}: контрольная сумма не совпала")
                _safe_extract(blob, staging)
                versions[name] = version
            staging.replace(target)
        except BaseException:
            shutil.rmtree(staging, ignore_errors=True)
            raise
        previous = (self.pointer() or {}).get("dir")
        self._write_pointer({
            "dir": target.name,
            "versions": versions,
            "channel": channel,
            "installed_at": datetime.now().isoformat(timespec="seconds"),
        })
        self._prune(keep={target.name, previous})
        return versions

    def _write_pointer(self, data: dict[str, Any]) -> None:
        temporary = self.root / (POINTER + ".tmp")
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(temporary, self.root / POINTER)

    def _prune(self, keep: set[Optional[str]]) -> None:
        for child in self.root.iterdir():
            if child.is_dir() and child.name.startswith("set-") and child.name not in keep:
                shutil.rmtree(child, ignore_errors=True)


def _safe_extract(blob: bytes, target: Path) -> None:
    root = target.resolve()
    with zipfile.ZipFile(io.BytesIO(blob)) as archive:
        for member in archive.infolist():
            destination = (target / member.filename).resolve()
            if destination != root and root not in destination.parents:
                raise UpdateError(f"подозрительный путь в архиве: {member.filename}")
        archive.extractall(target)


def _newer(candidate: str, current: str) -> bool:
    try:
        return Version(candidate) > Version(current)
    except InvalidVersion:
        return candidate != current


def loaded_versions() -> dict[str, Optional[str]]:
    """Версии, которые реально загружены в этот процесс."""
    try:
        from yt_dlp.version import __version__ as ytdlp_version
    except Exception:  # noqa: BLE001
        ytdlp_version = None
    try:
        ejs_version: Optional[str] = metadata.version("yt-dlp-ejs")
    except metadata.PackageNotFoundError:
        ejs_version = None
    return {"yt-dlp": ytdlp_version, "yt-dlp-ejs": ejs_version}


def runtime_info(runtime: RuntimePackages, channel: str) -> dict[str, Any]:
    loaded = loaded_versions()
    pointer = runtime.pointer() or {}
    installed = (pointer.get("versions") or {}).get("yt-dlp")
    pending = bool(installed and loaded["yt-dlp"] and _newer(installed, loaded["yt-dlp"]))
    return {
        "version": loaded["yt-dlp"],
        "ejs_version": loaded["yt-dlp-ejs"],
        "channel": channel,
        "installed": installed,
        "pending_restart": pending,
    }
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/ytdlp_runtime.py backend/tests/fakes.py backend/tests/test_ytdlp_runtime.py
git commit -m "Add self-updating yt-dlp runtime packages from PyPI"
```

---

### Task 6: Контекст, приложение FastAPI, API ядра, WebSocket

**Files:**
- Create: `backend/mymusic/context.py`, `backend/mymusic/app.py`, `backend/mymusic/api/__init__.py`, `backend/mymusic/api/deps.py`, `backend/mymusic/api/system.py`, `backend/mymusic/api/settings_api.py`, `backend/mymusic/api/tools_api.py`
- Modify: `backend/tests/conftest.py` (фикстуры `ctx`, `client`)
- Test: `backend/tests/test_api_core.py`, `backend/tests/test_api_tools.py`

**Interfaces:**
- Consumes: всё из Tasks 1-5.
- Produces:
  - `DEFAULT_ORIGINS`, `EXIT_RESTART = 75`; `AppContext` (поля `paths, token, origins, db, settings, secrets, presets, bus, tools, runtime, services, http_json, exit_handler`; методы `start()`, `stop()`, `request_exit(code)`); `build_context(paths, token, *, origins, secrets, settings_defaults, which, version_of, runtime) -> AppContext`.
  - `create_app(ctx) -> FastAPI`; `AuthMiddleware`.
  - Маршруты: `GET /api/health`, `POST /api/system/restart`, `GET|PUT /api/settings`, `GET /api/onboarding/suggestions`, `GET /api/secrets/status`, `PUT /api/secrets`, `GET /api/secrets/env-candidate`, `POST /api/secrets/import-env`, `POST /api/secrets/verify`, `GET|POST /api/presets`, `DELETE /api/presets/{id}`, `GET /api/tools`, `POST /api/tools/{name}/install`, `POST /api/tools/ytdlp/check`, `POST /api/tools/ytdlp/update`, `WS /ws`.
  - События: `settings`, `secrets`, `tool_install`, `ytdlp_update`, приветствие `hello`.

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/conftest.py`

```python
"""Общие фикстуры тестов бэкенда."""

from __future__ import annotations

import pytest

from mymusic.paths import AppPaths

TOKEN = "test-token-0123456789"


@pytest.fixture()
def token() -> str:
    return TOKEN


@pytest.fixture()
def paths(tmp_path) -> AppPaths:
    return AppPaths(tmp_path / "data").ensure()


@pytest.fixture()
def ctx(paths):
    from mymusic.context import build_context
    from mymusic.keystore import MemorySecretStore
    from mymusic.settings import Settings

    context = build_context(
        paths,
        TOKEN,
        secrets=MemorySecretStore(),
        settings_defaults=Settings,
        which=lambda name: None,
        version_of=lambda cmd: None,
    )
    context.http_json = lambda url, params: None
    context.exit_codes = []
    context.exit_handler = context.exit_codes.append
    yield context
    context.bus.close()
    context.db.close()


@pytest.fixture()
def client(ctx):
    from fastapi.testclient import TestClient

    from mymusic.app import create_app

    with TestClient(create_app(ctx), headers={"Authorization": f"Bearer {TOKEN}"}) as test_client:
        yield test_client
```

**File:** `backend/tests/test_api_core.py`

```python
"""Ядро API: авторизация, origin, настройки, ключи, пресеты, события."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from mymusic.app import create_app


def raw_client(ctx, **kwargs) -> TestClient:
    return TestClient(create_app(ctx), **kwargs)


class TestAuth:
    def test_requires_token(self, ctx):
        with raw_client(ctx) as raw:
            assert raw.get("/api/health").status_code == 401

    def test_bearer_token(self, client):
        body = client.get("/api/health").json()
        assert body["version"] == "0.1.0"
        assert "ytdlp" in body

    def test_token_in_query(self, ctx, token):
        with raw_client(ctx) as raw:
            assert raw.get(f"/api/health?t={token}").status_code == 200

    def test_wrong_token(self, ctx):
        with raw_client(ctx, headers={"Authorization": "Bearer nope"}) as raw:
            assert raw.get("/api/health").status_code == 401

    def test_foreign_origin_rejected(self, client):
        assert client.get("/api/health", headers={"Origin": "https://evil.example"}).status_code == 403

    def test_app_origin_gets_cors(self, client):
        response = client.get("/api/health", headers={"Origin": "http://tauri.localhost"})
        assert response.status_code == 200
        assert response.headers["access-control-allow-origin"] == "http://tauri.localhost"

    def test_preflight_without_token(self, ctx):
        headers = {
            "Origin": "http://tauri.localhost",
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "authorization,content-type",
        }
        with raw_client(ctx) as raw:
            assert raw.options("/api/settings", headers=headers).status_code == 200


class TestSettingsApi:
    def test_roundtrip(self, client):
        assert client.put("/api/settings", json={"download": {"concurrency": 4}}).status_code == 200
        assert client.get("/api/settings").json()["download"]["concurrency"] == 4

    def test_invalid_value(self, client):
        assert client.put("/api/settings", json={"download": {"concurrency": 99}}).status_code == 422

    def test_unknown_field(self, client):
        assert client.put("/api/settings", json={"download": {"concurency": 2}}).status_code == 422

    def test_missing_library_root(self, client, tmp_path):
        response = client.put("/api/settings", json={"library": {"root": str(tmp_path / "nope")}})
        assert response.status_code == 422
        assert "не найдена" in response.json()["detail"]
        assert client.get("/api/settings").json()["library"]["root"] is None

    def test_library_root_creates_inbox(self, client, tmp_path):
        root = tmp_path / "Music"
        root.mkdir()
        assert client.put("/api/settings", json={"library": {"root": str(root)}}).status_code == 200
        assert (root / "_inbox").is_dir()

    def test_suggestions(self, client):
        body = client.get("/api/onboarding/suggestions").json()
        assert set(body) == {"library_root", "env_file", "contact_email"}


class TestSecretsApi:
    def test_set_and_status(self, client):
        response = client.put("/api/secrets", json={"lastfm_api_key": "lfm-key-123456"})
        assert response.json() == {"lastfm_api_key": True, "acoustid_api_key": False}
        assert client.get("/api/secrets/status").json()["lastfm_api_key"] is True

    def test_clear(self, client):
        client.put("/api/secrets", json={"lastfm_api_key": "lfm-key-123456"})
        assert client.put("/api/secrets", json={"lastfm_api_key": None}).json()["lastfm_api_key"] is False

    def test_unknown_name(self, client):
        assert client.put("/api/secrets", json={"password": "x"}).status_code == 422

    def test_import_env(self, client, tmp_path):
        env = tmp_path / ".env"
        env.write_text("LASTFM_API_KEY=abc123456\nACOUSTID_API_KEY=\n", encoding="utf-8")
        body = client.post("/api/secrets/import-env", json={"path": str(env)}).json()
        assert body["imported"] == ["lastfm_api_key"]
        assert body["status"]["lastfm_api_key"] is True

    def test_import_env_missing_file(self, client, tmp_path):
        assert client.post("/api/secrets/import-env", json={"path": str(tmp_path / "no.env")}).status_code == 404

    def test_verify(self, client, ctx):
        ctx.http_json = lambda url, params: {"artist": {}} if "audioscrobbler" in url else {"status": "ok"}
        client.put("/api/secrets", json={"lastfm_api_key": "lfm-key-123456", "acoustid_api_key": "acid-key-1234"})
        assert client.post("/api/secrets/verify").json() == {"lastfm": "ok", "acoustid": "ok"}


class TestPresetsApi:
    def test_builtins(self, client):
        assert [p["id"] for p in client.get("/api/presets").json()][:3] == ["original", "mp3-320", "m4a"]

    def test_create_and_delete(self, client):
        response = client.post("/api/presets", json={"name": "Opus", "options": {"format": "opus"}})
        assert response.status_code == 201
        assert client.delete(f"/api/presets/{response.json()['id']}").status_code == 204

    def test_builtin_conflict(self, client):
        assert client.delete("/api/presets/original").status_code == 409

    def test_unknown(self, client):
        assert client.delete("/api/presets/nope").status_code == 404

    def test_invalid_options(self, client):
        assert client.post("/api/presets", json={"name": "X", "options": {"format": "wav"}}).status_code == 422


class TestEvents:
    def test_websocket_requires_token(self, ctx):
        with raw_client(ctx) as raw:
            with pytest.raises(WebSocketDisconnect):
                with raw.websocket_connect("/ws") as ws:
                    ws.receive_json()

    def test_websocket_receives_published(self, client, ctx, token):
        with client.websocket_connect(f"/ws?t={token}") as ws:
            assert ws.receive_json()["type"] == "hello"
            ctx.bus.publish("job", {"id": "j1"})
            message = ws.receive_json()
        assert message["type"] == "job"
        assert message["data"] == {"id": "j1"}

    def test_settings_change_is_published(self, client, token):
        with client.websocket_connect(f"/ws?t={token}") as ws:
            ws.receive_json()
            client.put("/api/settings", json={"appearance": {"theme": "dark"}})
            message = ws.receive_json()
        assert message["type"] == "settings"
        assert message["data"]["appearance"]["theme"] == "dark"


def test_restart_requests_exit(client, ctx):
    assert client.post("/api/system/restart").json() == {"ok": True}
    assert ctx.exit_codes == [75]
```

**File:** `backend/tests/test_api_tools.py`

```python
"""API инструментов и обновления yt-dlp."""

from __future__ import annotations

import threading
import zipfile

import requests
from fakes import FakePyPI, make_wheel

from mymusic.ytdlp_runtime import RuntimePackages


def test_tools_listing(client):
    body = client.get("/api/tools").json()
    assert [tool["name"] for tool in body["tools"]] == ["ffmpeg", "js_runtime", "fpcalc"]
    assert body["installing"] == []
    assert "version" in body["ytdlp"]


def test_install_unknown(client):
    assert client.post("/api/tools/nope/install").status_code == 404


def test_install_starts(client, ctx):
    def fake_download(url, dest, progress):
        with zipfile.ZipFile(dest, "w") as archive:
            archive.writestr("deno.exe", b"deno")
        return dest

    done = threading.Event()
    ctx.bus.add_listener(
        lambda m: done.set() if m["type"] == "tool_install" and m["data"]["state"] == "done" else None
    )
    ctx.tools.downloader = fake_download
    response = client.post("/api/tools/js_runtime/install")
    assert response.status_code == 202
    assert response.json() == {"started": True}
    assert done.wait(5)


def fake_runtime(ctx) -> FakePyPI:
    fake = FakePyPI({
        "yt-dlp": {"2099.1.1": make_wheel("yt-dlp", "2099.1.1")},
        "yt-dlp-ejs": {"0.9.0": make_wheel("yt-dlp-ejs", "0.9.0")},
    })
    ctx.runtime = RuntimePackages(ctx.paths.packages, fetch_json=fake.fetch_json, fetch_bytes=fake.fetch_bytes)
    return fake


def test_ytdlp_check_and_update(client, ctx):
    fake_runtime(ctx)
    body = client.post("/api/tools/ytdlp/check").json()
    assert body["latest"] == "2099.1.1"
    assert body["available"] is True
    assert client.get("/api/settings").json()["tools"]["ytdlp_last_check"]

    done = threading.Event()
    ctx.bus.add_listener(
        lambda m: done.set() if m["type"] == "ytdlp_update" and m["data"]["state"] == "done" else None
    )
    assert client.post("/api/tools/ytdlp/update").status_code == 202
    assert done.wait(5)
    assert ctx.runtime.pointer()["versions"]["yt-dlp"] == "2099.1.1"
    assert client.get("/api/tools").json()["ytdlp"]["pending_restart"] is True


def test_ytdlp_check_network_error(client, ctx):
    def offline(url):
        raise requests.ConnectionError("offline")

    ctx.runtime = RuntimePackages(ctx.paths.packages, fetch_json=offline, fetch_bytes=offline)
    assert client.post("/api/tools/ytdlp/check").status_code == 502
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.context'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/context.py`

```python
"""Всё, что живёт один процесс: пути, база, настройки, ключи, шина, сервисы."""

from __future__ import annotations

import logging
import shutil
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from .db import Database
from .events import EventBus
from .keycheck import JsonGetter, requests_get_json
from .keystore import SECRET_NAMES, KeyringSecretStore, SecretStore
from .logs import MASKER
from .paths import AppPaths
from .presets import PresetStore
from .settings import Settings, SettingsStore, default_settings
from .tools.locate import VersionOf, Which
from .tools.process import run_text
from .tools.service import ToolsService
from .ytdlp_runtime import RuntimePackages

log = logging.getLogger("mymusic.context")

DEFAULT_ORIGINS = frozenset({
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
    "http://localhost:1420",
    "http://127.0.0.1:1420",
})
# Код выхода «перезапустите меня»: оболочка не считает его падением.
EXIT_RESTART = 75


@dataclass
class AppContext:
    paths: AppPaths
    token: str
    origins: frozenset[str]
    db: Database
    settings: SettingsStore
    secrets: SecretStore
    presets: PresetStore
    bus: EventBus
    tools: ToolsService
    runtime: RuntimePackages
    services: list[Any] = field(default_factory=list)
    http_json: JsonGetter = requests_get_json
    exit_handler: Optional[Callable[[int], None]] = None

    def start(self) -> None:
        for service in self.services:
            service.start()

    def stop(self) -> None:
        for service in reversed(self.services):
            try:
                service.stop()
            except Exception:  # noqa: BLE001
                log.exception("сервис %s не остановился", service)

    def request_exit(self, code: int) -> None:
        if self.exit_handler:
            self.exit_handler(code)


def build_context(
    paths: AppPaths,
    token: str,
    *,
    origins: frozenset[str] = DEFAULT_ORIGINS,
    secrets: Optional[SecretStore] = None,
    settings_defaults: Callable[[], Settings] = default_settings,
    which: Which = shutil.which,
    version_of: VersionOf = run_text,
    runtime: Optional[RuntimePackages] = None,
) -> AppContext:
    paths.ensure()
    db = Database(paths.db)
    bus = EventBus()
    settings = SettingsStore(
        db,
        on_change=lambda value: bus.publish("settings", value.model_dump()),
        defaults_factory=settings_defaults,
    )
    secret_store = secrets if secrets is not None else KeyringSecretStore()
    for name in SECRET_NAMES:
        MASKER.add(secret_store.get(name))
    return AppContext(
        paths=paths,
        token=token,
        origins=origins,
        db=db,
        settings=settings,
        secrets=secret_store,
        presets=PresetStore(db),
        bus=bus,
        tools=ToolsService(paths, settings, bus, which=which, version_of=version_of),
        runtime=runtime or RuntimePackages(paths.packages),
    )
```

**File:** `backend/mymusic/app.py`

```python
"""FastAPI-приложение: авторизация, CORS, маршруты, WebSocket событий."""

from __future__ import annotations

import asyncio
import hmac
import json
import time
from contextlib import asynccontextmanager
from urllib.parse import parse_qs

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .api import register
from .context import AppContext


class AuthMiddleware:
    """Пропускает только запросы с токеном и только из окна приложения.

    Токен приходит в заголовке Authorization или в параметре t: аудио и
    WebSocket в браузере заголовок задать не могут. Запрос с чужим Origin
    отклоняется, даже если токен верный.
    """

    def __init__(self, app, token: str, origins: frozenset[str]) -> None:
        self.app = app
        self.token = token.encode()
        self.origins = origins

    async def __call__(self, scope, receive, send):
        if scope["type"] not in ("http", "websocket"):
            return await self.app(scope, receive, send)
        if scope["type"] == "http" and scope["method"] == "OPTIONS":
            return await self.app(scope, receive, send)
        headers = {key.decode("latin-1").lower(): value.decode("latin-1")
                   for key, value in scope.get("headers", [])}
        origin = headers.get("origin")
        if origin and origin not in self.origins:
            return await self._reject(scope, receive, send, 403, "origin not allowed")
        if not self._token_ok(scope, headers):
            return await self._reject(scope, receive, send, 401, "unauthorized")
        return await self.app(scope, receive, send)

    def _token_ok(self, scope, headers: dict[str, str]) -> bool:
        supplied = ""
        authorization = headers.get("authorization", "")
        if authorization.lower().startswith("bearer "):
            supplied = authorization[7:].strip()
        if not supplied:
            query = parse_qs(scope.get("query_string", b"").decode("latin-1"))
            supplied = (query.get("t") or [""])[0]
        return bool(supplied) and hmac.compare_digest(supplied.encode(), self.token)

    async def _reject(self, scope, receive, send, status: int, detail: str) -> None:
        if scope["type"] == "websocket":
            await receive()
            await send({"type": "websocket.close", "code": 4401 if status == 401 else 4403})
            return
        body = json.dumps({"detail": detail}).encode()
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [(b"content-type", b"application/json"),
                        (b"content-length", str(len(body)).encode())],
        })
        await send({"type": "http.response.body", "body": body})


def create_app(ctx: AppContext) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        ctx.bus.bind(asyncio.get_running_loop())
        ctx.start()
        try:
            yield
        finally:
            ctx.stop()

    app = FastAPI(title="My Music", version=__version__, lifespan=lifespan,
                  docs_url=None, redoc_url=None)
    app.state.ctx = ctx
    # Порядок важен: добавленная позже мидлварь внешняя. CORS снаружи
    # отвечает на preflight, авторизация внутри проверяет остальное.
    app.add_middleware(AuthMiddleware, token=ctx.token, origins=ctx.origins)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=sorted(ctx.origins),
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Range", "Accept-Ranges", "Content-Length"],
    )
    register(app)

    @app.websocket("/ws")
    async def events(websocket: WebSocket) -> None:
        await websocket.accept()
        queue = ctx.bus.subscribe()
        receiver = asyncio.create_task(_drain(websocket))
        try:
            await websocket.send_json({"type": "hello", "data": {"version": __version__}, "ts": time.time()})
            while True:
                getter = asyncio.create_task(queue.get())
                done, _ = await asyncio.wait({getter, receiver}, return_when=asyncio.FIRST_COMPLETED)
                if receiver in done:
                    getter.cancel()
                    break
                await websocket.send_json(getter.result())
        except (WebSocketDisconnect, RuntimeError):
            pass
        finally:
            receiver.cancel()
            ctx.bus.unsubscribe(queue)

    return app


async def _drain(websocket: WebSocket) -> None:
    """Читает входящие сообщения, пока клиент не отключится."""
    try:
        while True:
            message = await websocket.receive()
            if message["type"] == "websocket.disconnect":
                return
    except Exception:  # noqa: BLE001
        return
```

**File:** `backend/mymusic/api/__init__.py`

```python
"""Маршруты HTTP API."""

from __future__ import annotations

from fastapi import FastAPI

from . import settings_api, system, tools_api


def register(app: FastAPI) -> None:
    for module in (system, settings_api, tools_api):
        app.include_router(module.router, prefix="/api")
```

**File:** `backend/mymusic/api/deps.py`

```python
"""Зависимости маршрутов."""

from __future__ import annotations

from fastapi import Request

from ..context import AppContext


def get_ctx(request: Request) -> AppContext:
    return request.app.state.ctx
```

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

router = APIRouter(tags=["system"])


@router.get("/health")
def health(ctx: AppContext = Depends(get_ctx)) -> dict:
    channel = ctx.settings.get().tools.ytdlp_channel
    return {"version": __version__, "pid": os.getpid(), "ytdlp": runtime_info(ctx.runtime, channel)}


@router.post("/system/restart")
def restart(background: BackgroundTasks, ctx: AppContext = Depends(get_ctx)) -> dict:
    """Просит оболочку перезапустить бэкенд: нужно после обновления yt-dlp."""
    background.add_task(ctx.request_exit, EXIT_RESTART)
    return {"ok": True}
```

**File:** `backend/mymusic/api/settings_api.py`

```python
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
from .deps import get_ctx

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


@router.get("/onboarding/suggestions")
def suggestions() -> dict:
    env_file = discover_env_file()
    return {
        "library_root": str(suggest_library_root()),
        "env_file": str(env_file) if env_file else None,
        "contact_email": discover_contact_email(),
    }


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


@router.get("/secrets/env-candidate")
def env_candidate() -> dict:
    found = discover_env_file()
    return {"path": str(found) if found else None}


class ImportEnvRequest(BaseModel):
    path: Optional[str] = None


@router.post("/secrets/import-env")
def post_import_env(request: ImportEnvRequest, ctx: AppContext = Depends(get_ctx)) -> dict:
    path = Path(request.path) if request.path else discover_env_file()
    if path is None or not path.is_file():
        raise HTTPException(404, detail="файл .env не найден")
    imported = import_env(ctx.secrets, path)
    for name in imported:
        MASKER.add(ctx.secrets.get(name))
    status = secrets_status(ctx.secrets)
    ctx.bus.publish("secrets", status)
    return {"imported": imported, "status": status}


@router.post("/secrets/verify")
def verify(ctx: AppContext = Depends(get_ctx)) -> dict[str, str]:
    return {
        "lastfm": verify_lastfm(ctx.secrets.get("lastfm_api_key"), ctx.http_json),
        "acoustid": verify_acoustid(ctx.secrets.get("acoustid_api_key"), ctx.http_json),
    }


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
        parts.append(f"{location}: {error.get('msg')}" if location else str(error.get("msg")))
    return "; ".join(parts)
```

**File:** `backend/mymusic/api/tools_api.py`

```python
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
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic backend/tests
git commit -m "Add FastAPI app with token auth, core API and event WebSocket"
```
