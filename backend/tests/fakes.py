"""Подделки внешних сервисов для тестов."""

from __future__ import annotations

import copy
import hashlib
import io
import shutil
import threading
import time
import zipfile
from pathlib import Path
from typing import Any, Callable, Optional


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


def make_fake_ydl(responses: dict[str, Any]) -> type:
    """Класс-подделка YoutubeDL с ответами по URL.

    Значение: словарь info (отдаётся копией), исключение (бросается) или
    функция (ydl, url, download) -> info для сложного поведения.
    """

    class FakeYDL:
        created: list[dict] = []

        def __init__(self, params: dict) -> None:
            self.params = params
            FakeYDL.created.append(params)

        def __enter__(self) -> "FakeYDL":
            return self

        def __exit__(self, *exc_info) -> bool:
            return False

        def extract_info(self, url: str, download: bool = False) -> dict:
            from yt_dlp.utils import DownloadError

            response = responses.get(url)
            if callable(response):
                return response(self, url, download)
            if isinstance(response, BaseException):
                raise response
            if response is None:
                raise DownloadError(f"ERROR: Unsupported URL: {url}")
            return copy.deepcopy(response)

    return FakeYDL


def fake_download(
    source_audio: Path,
    video_id: str,
    *,
    steps: int = 3,
    wait: Optional[threading.Event] = None,
    part_file: bool = False,
    thumbnail_size: Optional[tuple[int, int]] = (1280, 720),
    chapters: Optional[list[str]] = None,
    counter: Optional[dict] = None,
    estimate: bool = False,
) -> Callable:
    """Поведение для make_fake_ydl: хуки прогресса, файл, миниатюра, главы.

    estimate: размер приходит дробной оценкой total_bytes_estimate, как у HLS.
    """

    def behaviour(ydl, url: str, download: bool) -> dict:
        from PIL import Image

        params = ydl.params
        home = Path(params["paths"]["home"])
        temp = Path(params["paths"]["temp"])
        stem = params["outtmpl"]["default"].replace(".%(ext)s", "").replace("%%", "%")
        suffix = source_audio.suffix.lstrip(".")
        hooks = params.get("progress_hooks") or []
        if counter is not None:
            with counter["lock"]:
                counter["active"] += 1
                counter["max"] = max(counter["max"], counter["active"])
        try:
            if part_file:
                (temp / f"{stem}.webm.part").write_bytes(b"partial")
            total = 1000
            size = {"total_bytes_estimate": total + 0.75} if estimate else {"total_bytes": total}
            for step in range(1, steps + 1):
                for hook in hooks:
                    hook({"status": "downloading", "downloaded_bytes": step * total // steps,
                          **size, "speed": 100.0, "eta": 1})
            if wait is not None:
                while not wait.is_set():
                    for hook in hooks:
                        hook({"status": "downloading", "downloaded_bytes": 500, **size})
                    time.sleep(0.01)
            for hook in hooks:
                hook({"status": "finished", "downloaded_bytes": total, "total_bytes": total})
        finally:
            if counter is not None:
                with counter["lock"]:
                    counter["active"] -= 1
        target = home / f"{stem}.{suffix}"
        shutil.copy(source_audio, target)
        if thumbnail_size:
            Image.new("RGB", thumbnail_size, (200, 30, 30)).save(home / f"{stem}.png")
        info: dict[str, Any] = {"id": video_id, "title": "x", "requested_downloads": [{"filepath": str(target)}]}
        if chapters:
            parts = []
            for number, title in enumerate(chapters, 1):
                path = home / f"{number:02d} - {title} [{video_id}].{suffix}"
                shutil.copy(source_audio, path)
                parts.append({"title": title, "start_time": 0, "end_time": 1, "filepath": str(path)})
            info["chapters"] = parts
        return info

    return behaviour


def probe_or_download(info: dict, download_behaviour: Callable) -> Callable:
    """Один URL: превью отдаёт info, загрузка идёт через download_behaviour."""

    def behaviour(ydl, url: str, download: bool) -> dict:
        if download:
            return download_behaviour(ydl, url, download)
        return copy.deepcopy(info)

    return behaviour


class FakeYTMusicClient:
    """Подделка ytmusicapi.YTMusic."""

    def __init__(self, songs=None, albums=None, album_details=None, browse_ids=None) -> None:
        self.songs = songs or []
        self.albums = albums or []
        self.album_details = album_details or {}
        self.browse_ids = browse_ids or {}

    def search(self, query, filter=None, limit=20):
        return list(self.songs if filter == "songs" else self.albums)[:limit]

    def get_album(self, browse_id):
        return copy.deepcopy(self.album_details[browse_id])

    def get_album_browse_id(self, playlist_id):
        return self.browse_ids.get(playlist_id)


def wait_until(predicate: Callable[[], bool], timeout: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.02)
    return predicate()
