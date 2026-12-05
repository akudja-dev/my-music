"""Статус и установка внешних программ."""

from __future__ import annotations

import logging
import shutil
import threading
import time
from dataclasses import replace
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
# Статус спрашивают на каждое создание YoutubeDL: запуск процесса ради версии
# стоит сотни миллисекунд, а на зависшем сетевом диске ждёт весь таймаут.
STATUS_TTL = 60.0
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
        self._statuses: dict[str, tuple[tuple, float, ToolStatus]] = {}

    def status(self, name: str) -> ToolStatus:
        tools = self.settings.get().tools
        key = self._key(name, tools)
        with self._lock:
            cached = self._statuses.get(name)
            if cached and cached[0] == key and time.monotonic() - cached[1] < STATUS_TTL:
                return replace(cached[2])
        found = self._detect(name, tools)
        with self._lock:
            self._statuses[name] = (key, time.monotonic(), found)
        return replace(found)

    def invalidate(self) -> None:
        """Сброс кэша: настройки сменились или инструмент только что установился."""
        with self._lock:
            self._statuses.clear()

    def _key(self, name: str, tools) -> tuple:
        if name == "ffmpeg":
            return (str(self.paths.tools), tools.ffmpeg_path)
        if name == "js_runtime":
            return (str(self.paths.tools), tools.js_runtime, tools.js_runtime_path)
        if name == "fpcalc":
            return (str(self.paths.tools), tools.fpcalc_path)
        raise KeyError(name)

    def _detect(self, name: str, tools) -> ToolStatus:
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
            self.invalidate()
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
