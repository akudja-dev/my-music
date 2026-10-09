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
