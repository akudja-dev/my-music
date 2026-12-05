"""Общие мелочи: время записи и сравнение путей.

Раньше эти функции жили копиями в нескольких модулях и расходились
в деталях (например, в обработке разделителей корня диска).
"""

from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path
from typing import Any


def now() -> str:
    """Метка времени для записей в базе: секунды, локальное время."""
    return datetime.now().isoformat(timespec="seconds")


def norm(path: Any) -> str:
    """Путь в виде для сравнения: абсолютный, в регистре файловой системы."""
    return os.path.normcase(os.path.abspath(str(path)))


def within(path: Any, root: Any) -> bool:
    """Лежит ли путь внутри корня (или совпадает с ним)."""
    child = norm(path)
    parent = norm(root).rstrip("\\/")
    return child == parent or child.startswith(parent + os.sep)


def real(path: Any) -> Path:
    """Путь с раскрытыми ссылками и джанкциями: проверка корней должна видеть цель."""
    return Path(os.path.realpath(str(path)))
