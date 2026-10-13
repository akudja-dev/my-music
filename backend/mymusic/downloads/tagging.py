"""Теги и обложка скачанного файла."""

from __future__ import annotations

import io
import logging
from pathlib import Path
from typing import Any, Callable, Optional

import requests
from PIL import Image

from musictidy.models import TagSet
from musictidy.tags import write_file

from .models import TagGuess
from .proxy import requests_proxies

log = logging.getLogger("mymusic.tagging")

THUMB_EXTS = (".jpg", ".jpeg", ".png", ".webp")
COVER_SIZE = 1200


def square_cover(data: bytes, size: int = COVER_SIZE) -> Optional[bytes]:
    """Квадрат из центра картинки, не больше size, в JPEG."""
    try:
        with Image.open(io.BytesIO(data)) as source:
            image = source.convert("RGB")
    except (OSError, ValueError):
        return None
    side = min(image.size)
    left = (image.width - side) // 2
    top = (image.height - side) // 2
    image = image.crop((left, top, left + side, top + side))
    if side > size:
        image = image.resize((size, size), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=90)
    return buffer.getvalue()


def find_thumbnail(folder: Path, video_id: str) -> Optional[Path]:
    """Миниатюра, которую yt-dlp положил рядом с файлом."""
    marker = f"[{video_id}]"
    for path in sorted(folder.iterdir()):
        if path.is_file() and marker in path.name and path.suffix.lower() in THUMB_EXTS:
            return path
    return None


def fetch_cover(
    url: str, get: Optional[Callable[..., Any]] = None, proxy: Optional[str] = None
) -> Optional[bytes]:
    """Обложка по адресу из YouTube Music; proxy: адрес прокси из настроек загрузки."""
    try:
        response = (get or requests.get)(
            url, timeout=20, headers={"User-Agent": "MyMusic"}, proxies=requests_proxies(proxy)
        )
    except requests.RequestException as exc:
        log.debug("обложка %s не скачалась: %s", url, exc)
        return None
    if response.status_code != 200:
        return None
    return square_cover(response.content)


def to_tagset(tags: TagGuess, comment: Optional[str]) -> TagSet:
    return TagSet(
        title=tags.title,
        artist=tags.artist,
        albumartist=tags.albumartist,
        album=tags.album,
        date=str(tags.year) if tags.year else None,
        tracknumber=tags.tracknumber,
        tracktotal=tags.tracktotal,
        discnumber=tags.discnumber,
        comment=comment,
    )


def finalize_file(path: Path, tags: TagGuess, cover: Optional[bytes], source_url: Optional[str]) -> None:
    """Пишет теги, ссылку на источник в комментарий и обложку."""
    write_file(path, to_tagset(tags, source_url), art=cover)
