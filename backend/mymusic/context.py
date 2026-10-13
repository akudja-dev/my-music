"""Всё, что живёт один процесс: пути, база, настройки, ключи, шина, сервисы."""

from __future__ import annotations

import logging
import shutil
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from . import __version__
from .db import Database
from .downloads.manager import DownloadManager
from .downloads.preview import PreviewService
from .downloads.probe import Prober
from .downloads.sponsorblock import SponsorBlockGate
from .downloads.store import JobStore
from .downloads.ytdl import YtdlFactory
from .downloads.ytmusic import YTMusicSource
from .events import EventBus
from .keycheck import JsonGetter, requests_get_json
from .keystore import SECRET_NAMES, KeyringSecretStore, SecretStore
from .logs import MASKER
from .organize.config import FALLBACK_CONTACT
from .organize.covers import ReleaseCovers
from .organize.service import OrganizerService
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
    jobs: Optional[JobStore] = None
    ytmusic: Optional[YTMusicSource] = None
    ytdl: Optional[YtdlFactory] = None
    prober: Optional[Prober] = None
    downloads: Optional[DownloadManager] = None
    preview: Optional[PreviewService] = None
    organizer: Optional[OrganizerService] = None
    covers: Optional[ReleaseCovers] = None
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
    ydl_class: Optional[type] = None,
    ytmusic_factory: Optional[Callable[[Optional[dict[str, str]]], Any]] = None,
    http_session: Any = None,
    retry_delays: tuple[float, ...] = (5.0, 15.0),
    download_poll: float = 0.5,
    cover_get: Optional[Callable[..., Any]] = None,
    sponsorblock_gate: Optional[SponsorBlockGate] = None,
    engine_factory: Optional[Callable[..., Any]] = None,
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
    tools = ToolsService(paths, settings, bus, which=which, version_of=version_of)
    jobs = JobStore(db)
    ytmusic = YTMusicSource(ytmusic_factory, proxy=lambda: settings.get().download.proxy)
    ytdl = YtdlFactory(settings, tools, ydl_class)
    prober = Prober(ytdl, ytmusic, jobs.archive_has)
    downloads = DownloadManager(jobs, bus, settings, ytdl, prober, paths,
                                retry_delays=retry_delays, poll_interval=download_poll, cover_get=cover_get,
                                sponsorblock=sponsorblock_gate)
    preview = PreviewService(prober, ytdl, paths.preview_cache, tools.ffmpeg_location, session=http_session)
    organizer = OrganizerService(
        settings=settings, secrets=secret_store, tools=tools, paths=paths, db=db, bus=bus,
        jobs=jobs, prober=prober, engine_factory=engine_factory,
    )
    downloads.on_job_done = organizer.enqueue_job
    context = AppContext(
        paths=paths,
        token=token,
        origins=origins,
        db=db,
        settings=settings,
        secrets=secret_store,
        presets=PresetStore(db),
        bus=bus,
        tools=tools,
        runtime=runtime or RuntimePackages(paths.packages),
        jobs=jobs,
        ytmusic=ytmusic,
        ytdl=ytdl,
        prober=prober,
        downloads=downloads,
        preview=preview,
        organizer=organizer,
        covers=ReleaseCovers(paths.release_covers, f"MyMusic/{__version__} ( {FALLBACK_CONTACT} )"),
    )
    context.services.extend([organizer, downloads])
    return context
