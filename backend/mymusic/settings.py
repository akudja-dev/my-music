"""Настройки приложения: модель, хранение в SQLite, проверки путей."""

from __future__ import annotations

import copy
import json
import logging
import threading
import tomllib
from pathlib import Path
from typing import Any, Callable, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

from .db import Database
from .templates import TEMPLATE_NAMES, template_error
from .util import within

log = logging.getLogger("mymusic.settings")


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LibrarySettings(_Strict):
    root: Optional[str] = None
    inbox_name: str = Field("_inbox", min_length=1)
    # Медиатека: где пользователь хранит музыку, часто на сетевом диске. Если задана,
    # разобранное едет туда, а входящие остаются в root.
    collection: Optional[str] = None
    album_dir: str = "{albumartist}/{album} ({year})"
    compilation_dir: str = "Various Artists/{album} ({year})"
    track_file: str = "{track:02d} - {title}"
    multidisc_file: str = "{disc}-{track:02d} - {title}"
    loose_dir: str = "{albumartist}/Singles"
    loose_file: str = "{artist} - {title}"

    @field_validator(*TEMPLATE_NAMES)
    @classmethod
    def _template(cls, value: str) -> str:
        error = template_error(value)
        if error:
            raise ValueError(error)
        return value

    @field_validator("inbox_name")
    @classmethod
    def _inbox_name(cls, value: str) -> str:
        if any(char in value for char in '\\/:*?"<>|'):
            raise ValueError('имя папки входящих без символов \\ / : * ? " < > |')
        if value != value.strip() or value.endswith("."):
            raise ValueError("имя папки входящих без пробелов по краям и точки в конце")
        return value

    @field_validator("collection")
    @classmethod
    def _collection(cls, value: Optional[str]) -> Optional[str]:
        text = (value or "").strip()
        if not text:
            return None
        if not Path(text).is_absolute():
            raise ValueError(r"путь медиатеки должен быть полным: D:\Music или \\сервер\папка")
        trimmed = text.rstrip("\\/")
        # Корень диска без слэша (D:) означает текущую папку диска, а не корень.
        return text if trimmed.endswith(":") else trimmed

    def root_path(self) -> Optional[Path]:
        return Path(self.root) if self.root else None

    def collection_path(self) -> Optional[Path]:
        return Path(self.collection) if self.collection else None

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
    # Cover Art Archive отдаёт картинки с archive.org; где он не открывается, источник выключают.
    cover_art_archive: bool = True
    artist_image: bool = True
    embed_artist_image: bool = False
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
    # Тема одна: тёмное Стекло. Поле остаётся для старых сохранённых настроек.
    theme: Literal["system", "light", "dark"] = "system"
    accent: Literal["brand", "system", "sky", "mint", "lavender", "peach", "gold"] = "brand"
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
    except ValidationError as exc:
        # Молчаливый откат к дефолтам терял настройки пользователя без следа.
        log.warning("настройки в базе не прошли проверку, возвращаю значения по умолчанию: %s", exc)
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
    collection = settings.library.collection_path()
    inbox = settings.library.inbox_path()
    if collection is not None and inbox is not None and within(collection, inbox):
        return "Медиатека не может лежать во входящих"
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
