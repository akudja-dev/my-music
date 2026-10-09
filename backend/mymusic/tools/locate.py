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
