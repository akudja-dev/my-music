"""Работа с изображениями обложек."""

from __future__ import annotations

import io
import logging
from typing import Optional

from PIL import Image

log = logging.getLogger("musictidy.imaging")

Image.MAX_IMAGE_PIXELS = 80_000_000


def image_size(data: Optional[bytes]) -> Optional[tuple[int, int]]:
    """Размеры изображения или None, если оно не декодируется."""
    if not data:
        return None
    try:
        with Image.open(io.BytesIO(data)) as img:
            return img.size
    except Exception:  # noqa: BLE001
        return None


def is_good_enough(data: Optional[bytes], min_size: int) -> bool:
    """Годится ли уже имеющаяся обложка: декодируется и не мельче порога."""
    size = image_size(data)
    if not size:
        return False
    return min(size) >= min_size


def normalize_jpeg(data: bytes, max_size: int = 1200, quality: int = 90) -> Optional[bytes]:
    """Приводит изображение к JPEG нужного размера.

    Возвращает None, если изображение не читается.
    """
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.load()
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            if max(img.size) > max_size:
                img.thumbnail((max_size, max_size), Image.LANCZOS)
            buffer = io.BytesIO()
            img.save(buffer, format="JPEG", quality=quality, optimize=True, progressive=True)
            return buffer.getvalue()
    except Exception as exc:  # noqa: BLE001
        log.debug("не удалось нормализовать изображение: %s", exc)
        return None
