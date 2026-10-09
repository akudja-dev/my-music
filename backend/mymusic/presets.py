"""Пресеты загрузки: встроенные и сохранённые пользователем."""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from .db import Database
from .models import DownloadOptions


class Preset(BaseModel):
    id: str
    name: str
    options: DownloadOptions
    builtin: bool = False


BUILTIN: tuple[Preset, ...] = (
    Preset(id="original", name="Оригинал", options=DownloadOptions(format="original"), builtin=True),
    Preset(id="mp3-320", name="MP3 320", options=DownloadOptions(format="mp3", mp3_quality="320"), builtin=True),
    Preset(id="m4a", name="M4A для Apple", options=DownloadOptions(format="m4a"), builtin=True),
)


class PresetStore:
    def __init__(self, db: Database) -> None:
        self._db = db

    def list(self) -> list[Preset]:
        rows = self._db.query("SELECT id, name, options FROM presets ORDER BY created_at, id")
        custom = [
            Preset(id=row["id"], name=row["name"], options=DownloadOptions.model_validate(json.loads(row["options"])))
            for row in rows
        ]
        return [preset.model_copy(deep=True) for preset in BUILTIN] + custom

    def get(self, preset_id: str) -> Optional[Preset]:
        return next((preset for preset in self.list() if preset.id == preset_id), None)

    def create(self, name: str, options: DownloadOptions) -> Preset:
        clean = name.strip()
        if not clean:
            raise ValueError("у пресета должно быть название")
        preset = Preset(id=uuid.uuid4().hex[:12], name=clean, options=options)
        self._db.execute(
            "INSERT INTO presets(id, name, options, created_at) VALUES(?, ?, ?, ?)",
            (preset.id, preset.name, options.model_dump_json(), datetime.now().isoformat()),
        )
        return preset

    def delete(self, preset_id: str) -> None:
        if any(preset.id == preset_id for preset in BUILTIN):
            raise ValueError("встроенный пресет удалить нельзя")
        cursor = self._db.execute("DELETE FROM presets WHERE id = ?", (preset_id,))
        if cursor.rowcount == 0:
            raise KeyError(preset_id)
