"""Перегенерирует scripts/runtime-constraints.txt из собранного рантайма.

Порядок такой: пересобрать рантайм (build-runtime.ps1), проверить приложение,
затем запустить этот скрипт и закоммитить новый файл ограничений. Локальные
music-tidy и mymusic в файл не попадают: они ставятся из исходников.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "app" / "src-tauri" / "resources" / "runtime" / "python" / "Lib" / "site-packages"
TARGET = ROOT / "scripts" / "runtime-constraints.txt"
LOCAL = {"mymusic", "music_tidy"}
HEADER = (
    "# Зафиксированные версии рантайма: сборка установщика должна быть повторяемой.\n"
    "# Обновление: пересобрать рантайм, проверить приложение, затем перегенерировать файл\n"
    "# скриптом scripts/freeze-runtime.py. Локальные music-tidy и mymusic сюда не входят.\n"
)


def main() -> None:
    if not SITE.is_dir():
        raise SystemExit(f"рантайм не собран: {SITE}")
    rows: set[str] = set()
    for info in SITE.glob("*.dist-info"):
        meta = (info / "METADATA").read_text(encoding="utf-8", errors="replace")
        name = re.search(r"^Name: (.+)$", meta, re.MULTILINE)
        version = re.search(r"^Version: (.+)$", meta, re.MULTILINE)
        if not name or not version:
            continue
        if name.group(1).strip().lower().replace("-", "_") in LOCAL:
            continue
        rows.add(f"{name.group(1).strip()}=={version.group(1).strip()}")
    ordered = sorted(rows, key=str.lower)
    TARGET.write_text(HEADER + "\n".join(ordered) + "\n", encoding="utf-8")
    print(f"{len(ordered)} пакетов -> {TARGET}")


if __name__ == "__main__":
    main()
