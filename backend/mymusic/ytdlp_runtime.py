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
import threading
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
        self._update_lock = threading.Lock()
        self._updating = False

    # --- Защита от параллельных обновлений ---------------------------------

    def begin_update(self) -> bool:
        """True, если обновление можно начать; False, если оно уже идёт.

        Два одновременных install гоняют staging-папки и запись указателя.
        """
        with self._update_lock:
            if self._updating:
                return False
            self._updating = True
            return True

    def end_update(self) -> None:
        with self._update_lock:
            self._updating = False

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
