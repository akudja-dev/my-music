"""Запуск внешних программ без мигающих консолей."""

from __future__ import annotations

import subprocess
import sys
from typing import Optional

NO_WINDOW = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0


def run_text(cmd: list[str], timeout: float = 10) -> Optional[str]:
    """Первая непустая строка вывода команды или None при любой ошибке."""
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            creationflags=NO_WINDOW,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    for line in (result.stdout or result.stderr or "").splitlines():
        if line.strip():
            return line.strip()
    return None
