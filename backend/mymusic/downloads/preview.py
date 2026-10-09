"""Прослушивание до загрузки: прокси аудиопотока и короткий фрагмент через ffmpeg."""

from __future__ import annotations

import hashlib
import logging
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Optional

import requests

from ..tools.process import NO_WINDOW

log = logging.getLogger("mymusic.preview")

AUDIO_MIME = {
    "webm": "audio/webm", "weba": "audio/webm", "m4a": "audio/mp4", "mp4": "audio/mp4",
    "mp3": "audio/mpeg", "opus": "audio/ogg", "ogg": "audio/ogg", "flac": "audio/flac",
    "wav": "audio/wav", "aac": "audio/aac",
}
SNIPPET_KEEP = 30


@dataclass
class StreamInfo:
    url: str
    headers: dict[str, str] = field(default_factory=dict)
    ext: str = "webm"
    protocol: str = "https"
    mime: str = "audio/webm"


def pick_stream(info: dict[str, Any]) -> Optional[StreamInfo]:
    """Лучший аудиопоток, по возможности обычный HTTP, который можно проксировать."""
    formats = [
        item for item in info.get("formats") or []
        if item.get("vcodec") in ("none", None) and item.get("acodec") not in (None, "none") and item.get("url")
    ]
    http = [item for item in formats if str(item.get("protocol") or "").startswith("http")]
    pool = http or formats
    if not pool:
        if not info.get("url"):
            return None
        pool = [info]
    best = max(pool, key=lambda item: (item.get("abr") or 0, item.get("ext") == "webm"))
    ext = str(best.get("ext") or "webm")
    headers = dict(best.get("http_headers") or info.get("http_headers") or {})
    return StreamInfo(best["url"], headers, ext, str(best.get("protocol") or "https"), AUDIO_MIME.get(ext, "audio/webm"))


class PreviewService:
    def __init__(
        self,
        prober: Any,
        factory: Any,
        cache_dir: Path,
        ffmpeg_location: Callable[[], Optional[str]],
        session: Any = None,
        runner: Optional[Callable[..., Any]] = None,
    ) -> None:
        self.prober = prober
        self.factory = factory
        self.cache_dir = cache_dir
        self.ffmpeg_location = ffmpeg_location
        self.session = session or requests.Session()
        self.runner = runner or subprocess.run

    def stream_info(self, probe_id: str, entry_id: str) -> StreamInfo:
        raw = self.prober.raw(probe_id, entry_id)
        if raw is None or not (raw.get("formats") or raw.get("url")):
            probe = self.prober.get(probe_id)
            entry = next((item for item in probe.entries if item.id == entry_id), None) if probe else None
            if entry is None:
                raise LookupError("превью устарело, откройте ссылку заново")
            with self.factory.create({"skip_download": True}) as ydl:
                raw = ydl.extract_info(entry.url, download=False)
            self.prober.remember_raw(probe_id, entry_id, raw)
        stream = pick_stream(raw or {})
        if stream is None:
            raise LookupError("нет аудиопотока для прослушивания")
        return stream

    def snippet(self, stream: StreamInfo, key: str, seconds: int = 60) -> Path:
        """Первые seconds секунд потока в Opus: для HLS и прочего, что не проксируется."""
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        name = hashlib.sha1(key.encode("utf-8")).hexdigest()
        target = self.cache_dir / f"{name}.webm"
        if target.exists():
            return target
        folder = self.ffmpeg_location()
        ffmpeg = str(Path(folder) / "ffmpeg.exe") if folder else "ffmpeg"
        partial = self.cache_dir / f"{name}.part.webm"
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y"]
        if stream.headers:
            command += ["-headers", "".join(f"{k}: {v}\r\n" for k, v in stream.headers.items())]
        command += ["-i", stream.url, "-t", str(seconds), "-vn", "-c:a", "libopus", "-b:a", "96k", str(partial)]
        result = self.runner(command, capture_output=True, timeout=120, creationflags=NO_WINDOW)
        if getattr(result, "returncode", 1) != 0 or not partial.exists():
            partial.unlink(missing_ok=True)
            raise LookupError("не удалось подготовить фрагмент для прослушивания")
        partial.replace(target)
        self._prune()
        return target

    def _prune(self) -> None:
        files = sorted(self.cache_dir.glob("*.webm"), key=lambda path: path.stat().st_mtime, reverse=True)
        for path in files[SNIPPET_KEEP:]:
            path.unlink(missing_ok=True)
