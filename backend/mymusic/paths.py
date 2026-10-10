"""Где приложение хранит свои данные."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class AppPaths:
    """Папки данных приложения относительно корня (обычно %LOCALAPPDATA%\\MyMusic)."""

    root: Path

    @property
    def db(self) -> Path:
        return self.root / "app.db"

    @property
    def musictidy(self) -> Path:
        return self.root / "musictidy"

    @property
    def runtime(self) -> Path:
        return self.root / "runtime"

    @property
    def packages(self) -> Path:
        return self.runtime / "packages"

    @property
    def tools(self) -> Path:
        return self.root / "tools"

    @property
    def preview_cache(self) -> Path:
        return self.root / "cache" / "preview"

    @property
    def release_covers(self) -> Path:
        return self.root / "cache" / "covers"

    @property
    def logs(self) -> Path:
        return self.root / "logs"

    def ensure(self) -> "AppPaths":
        for folder in (self.root, self.musictidy, self.packages, self.tools,
                       self.preview_cache, self.logs):
            folder.mkdir(parents=True, exist_ok=True)
        return self


def default_root() -> Path:
    base = os.environ.get("LOCALAPPDATA") or str(Path.home() / "AppData" / "Local")
    return Path(base) / "MyMusic"
