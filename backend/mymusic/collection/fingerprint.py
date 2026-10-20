"""Сравнение записей по отпечатку Chromaprint.

fpcalc -raw отдаёт по 32-битному числу примерно на каждые 0,124 с звука.
Одна запись в другом кодеке совпадает почти побитно (0,93-0,99 доли
бит), разные записи около 0,5. Сдвиг начала (вступление клипа, тишина)
находится голосованием по совпавшим старшим битам.
"""

from __future__ import annotations

import json
import subprocess
from array import array
from collections import Counter
from pathlib import Path
from typing import Callable, Optional, Sequence

from ..tools.process import NO_WINDOW

# Порог «та же запись»: с запасом между 0,93 и 0,55, что дают замеры.
SAME_RECORDING = 0.75
LENGTH = 120
# До минуты сдвига: столько бывает у вступления в клипе.
MAX_OFFSET = 480
MIN_OVERLAP = 120
TOP_OFFSETS = 5

Fingerprint = Sequence[int]
Fingerprinter = Callable[[Path], Optional[tuple[float, list[int]]]]


def fpcalc_fingerprint(fpcalc: str, path: Path, timeout: float = 60) -> Optional[tuple[float, list[int]]]:
    """Длительность и сырой отпечаток первых двух минут или None, если fpcalc не справился."""
    try:
        result = subprocess.run(
            [fpcalc, "-raw", "-json", "-length", str(LENGTH), str(path)],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=timeout, creationflags=NO_WINDOW,
        )
        data = json.loads(result.stdout)
        values = [int(value) & 0xFFFFFFFF for value in data["fingerprint"]]
        return float(data.get("duration") or 0.0), values
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return None


def pack(values: Fingerprint) -> bytes:
    return array("I", values).tobytes()


def unpack(blob: bytes) -> list[int]:
    values = array("I")
    values.frombytes(blob)
    return values.tolist()


def similarity(left: Fingerprint, right: Fingerprint) -> float:
    """Доля совпавших бит при лучшем сдвиге, 0..1."""
    if not left or not right:
        return 0.0
    positions: dict[int, list[int]] = {}
    for position, value in enumerate(right):
        positions.setdefault(value >> 12, []).append(position)
    votes: Counter[int] = Counter()
    for position, value in enumerate(left):
        for other in positions.get(value >> 12, ()):
            offset = other - position
            if -MAX_OFFSET <= offset <= MAX_OFFSET:
                votes[offset] += 1
    offsets = {offset for offset, _ in votes.most_common(TOP_OFFSETS)} | {0}
    return max(_bits_alike(left, right, offset) for offset in offsets)


def _bits_alike(left: Fingerprint, right: Fingerprint, offset: int) -> float:
    start = max(0, -offset)
    stop = min(len(left), len(right) - offset)
    if stop - start < MIN_OVERLAP:
        return 0.0
    differ = sum((left[index] ^ right[index + offset]).bit_count() for index in range(start, stop))
    return 1.0 - differ / (32 * (stop - start))
