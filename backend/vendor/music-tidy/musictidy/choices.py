"""Запоминание ручного выбора между прогонами.

Спорные группы разбираются вручную, и повторять этот разбор при каждом
запуске бессмысленно. Выбор хранится в .musictidy/choices.json.

Ключ считается по составу файлов группы, а не по её порядку в прогоне:
номер группы меняется от одного добавленного файла, и выбор налип бы
на чужой трек.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

from .models import AlbumCandidate, ReleaseMatch

log = logging.getLogger("musictidy.choices")

STORE_VERSION = 1
SKIP = "__skip__"


def choice_key(candidate: AlbumCandidate) -> str:
    """Устойчивый ключ группы: хэш от состава её файлов."""
    parts = sorted(os.path.normcase(os.path.abspath(str(t.path))) for t in candidate.tracks)
    payload = "\n".join(parts)
    return hashlib.sha1(payload.encode("utf-8")).hexdigest()


class ChoiceStore:
    """Читает и пишет запомненные решения по спорным группам."""

    def __init__(self, path: Path, enabled: bool = True) -> None:
        self.path = path
        self.enabled = enabled
        self._data: dict[str, dict[str, Any]] = {}
        self._dirty = False
        self.applied = 0
        self.load()

    def load(self) -> None:
        if not self.path.exists():
            return
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError) as exc:
            log.warning("не удалось прочитать %s: %s", self.path.name, exc)
            return
        if not isinstance(raw, dict) or raw.get("version") != STORE_VERSION:
            log.info("файл выбора другой версии, начинаем заново")
            return
        stored = raw.get("choices")
        if isinstance(stored, dict):
            self._data = {k: v for k, v in stored.items() if isinstance(v, dict)}

    def get(self, candidate: AlbumCandidate) -> Optional[dict[str, Any]]:
        if not self.enabled:
            return None
        return self._data.get(choice_key(candidate))

    def release_id(self, candidate: AlbumCandidate) -> Optional[str]:
        """Идентификатор ранее выбранного релиза, если он был."""
        entry = self.get(candidate)
        if not entry:
            return None
        value = entry.get("release_id")
        return value if value and value != SKIP else None

    def is_skipped(self, candidate: AlbumCandidate) -> bool:
        entry = self.get(candidate)
        return bool(entry and entry.get("release_id") == SKIP)

    def remember(self, candidate: AlbumCandidate, match: Optional[ReleaseMatch]) -> None:
        """Запоминает выбранный релиз или отказ от выбора."""
        if not self.enabled:
            return
        self._data[choice_key(candidate)] = {
            "release_id": match.release_id if match else SKIP,
            "release": match.describe() if match else "пропущено",
            "files": [str(track.path) for track in candidate.tracks],
            "saved": datetime.now().isoformat(timespec="seconds"),
        }
        self._dirty = True

    def forget(self, candidate: AlbumCandidate) -> None:
        if self._data.pop(choice_key(candidate), None) is not None:
            self._dirty = True

    def clear(self) -> int:
        count = len(self._data)
        self._data.clear()
        self._dirty = True
        return count

    def save(self) -> None:
        if not (self.enabled and self._dirty):
            return
        payload = {
            "version": STORE_VERSION,
            "updated": datetime.now().isoformat(timespec="seconds"),
            "choices": self._data,
        }
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            self._dirty = False
        except OSError as exc:
            log.warning("не удалось сохранить %s: %s", self.path.name, exc)

    def __len__(self) -> int:
        return len(self._data)

    def __bool__(self) -> bool:
        """Хранилище есть, даже когда оно пустое.

        Без этого __len__ делал бы пустой стор ложным, и первый же
        выбор было бы некуда записать.
        """
        return True
