"""Схема OpenAPI для генерации типов TypeScript."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any


def export_openapi(target: Path) -> dict[str, Any]:
    from .app import create_app
    from .context import build_context
    from .keystore import MemorySecretStore
    from .paths import AppPaths
    from .settings import Settings

    with tempfile.TemporaryDirectory() as folder:
        ctx = build_context(AppPaths(Path(folder)), "openapi", secrets=MemorySecretStore(),
                            settings_defaults=Settings, which=lambda name: None, version_of=lambda cmd: None)
        try:
            schema = create_app(ctx).openapi()
        finally:
            ctx.bus.close()
            ctx.db.close()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(schema, ensure_ascii=False, indent=2), encoding="utf-8")
    return schema
