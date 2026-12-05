"""Скачивание инструментов с официальных релизов GitHub."""

from __future__ import annotations

import hashlib
import shutil
import zipfile
from pathlib import Path
from typing import Callable, Optional
from urllib.parse import urlsplit

import requests

DENO_URL = "https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip"
FFMPEG_URL = (
    "https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/"
    "ffmpeg-master-latest-win64-gpl.zip"
)
# Только официальные площадки релизов: адрес приходит из настроек и кода, не от пользователя.
ALLOWED_HOSTS = {"github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"}

Progress = Callable[[int, Optional[int]], None]


class InstallError(Exception):
    """Инструмент не удалось скачать или распаковать."""


def fpcalc_url() -> str:
    from musictidy.fingerprint import RELEASE_URL

    return RELEASE_URL.format(platform="windows-x86_64")


def _check_url(url: str) -> None:
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in ALLOWED_HOSTS:
        raise InstallError(f"ненадёжный адрес инструмента: {url}")


def _published_sha256(url: str) -> Optional[str]:
    """Хэш из файла .sha256sum рядом с релизом: Deno его публикует, FFmpeg-Builds нет."""
    try:
        response = requests.get(url + ".sha256sum", timeout=(10, 30), headers={"User-Agent": "MyMusic"})
        if response.status_code != 200:
            return None
        text = response.text.strip()
    except requests.RequestException:
        return None
    digest = text.split()[0] if text else ""
    return digest.lower() if len(digest) == 64 else None


def download(url: str, dest: Path, progress: Optional[Progress] = None) -> Path:
    """Скачивает файл потоком во временный .part и переименовывает по готовности.

    Если издатель публикует .sha256sum, содержимое сверяется с ним: оборванная
    или подменённая загрузка не должна попасть в папку инструментов.
    """
    _check_url(url)
    expected = _published_sha256(url)
    dest.parent.mkdir(parents=True, exist_ok=True)
    partial = dest.with_name(dest.name + ".part")
    digest = hashlib.sha256()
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
                    digest.update(block)
                    done += len(block)
                    if progress:
                        progress(done, total)
        if expected and digest.hexdigest() != expected:
            raise InstallError(f"{url}: контрольная сумма не совпала")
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
