"""Журнал операций и откат прогона.

Каждая операция пишется в журнал ДО выполнения, поэтому даже
аварийное завершение оставляет корректный след для отката.
"""

from __future__ import annotations

import hashlib
import json
import logging
import shutil
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator, Optional

from .models import TagSet
from .naming import long_path
from .tags import TagError, write_file

log = logging.getLogger("musictidy.journal")


class Journal:
    """Пишет операции в jsonl-файл."""

    def __init__(self, work_dir: Path, enabled: bool = True) -> None:
        self.work_dir = work_dir
        self.enabled = enabled
        self.journal_dir = work_dir / "journal"
        self.backup_dir = work_dir / "backup"
        self.path: Optional[Path] = None
        self._handle = None

    def start(self, root: Path) -> Optional[Path]:
        if not self.enabled:
            return None
        self.journal_dir.mkdir(parents=True, exist_ok=True)
        self.backup_dir.mkdir(parents=True, exist_ok=True)
        now = datetime.now()
        stamp = now.strftime("%Y%m%d-%H%M%S")
        # У каждого прогона свой файл: прогоны подряд в одну секунду иначе писали
        # бы в один журнал, и откат одного откатил бы оба. Миллисекунды держат
        # порядок по имени, а «_N» при совпадении сортируется после «.jsonl».
        base = f"run-{stamp}-{now.microsecond // 1000:03d}"
        attempt = 1
        while True:
            path = self.journal_dir / (f"{base}.jsonl" if attempt == 1 else f"{base}_{attempt}.jsonl")
            try:
                self._handle = open(path, "x", encoding="utf-8")
                break
            except FileExistsError:
                attempt += 1
        self.path = path
        self.record({"op": "run_start", "root": str(root), "time": stamp})
        return self.path

    def record(self, entry: dict[str, Any]) -> None:
        if not self.enabled or not self._handle:
            return
        self._handle.write(json.dumps(entry, ensure_ascii=False) + "\n")
        self._handle.flush()

    def backup_art(self, data: bytes) -> str:
        """Сохраняет исходную обложку и возвращает имя файла бэкапа."""
        digest = hashlib.sha1(data).hexdigest()
        target = self.backup_dir / f"{digest}.bin"
        if not target.exists():
            target.write_bytes(data)
        return target.name

    def close(self) -> None:
        if self._handle:
            self.record({"op": "run_end", "time": datetime.now().strftime("%Y%m%d-%H%M%S")})
            self._handle.close()
            self._handle = None


def list_journals(work_dir: Path) -> list[Path]:
    """Все журналы, от старых к новым."""
    journal_dir = work_dir / "journal"
    if not journal_dir.exists():
        return []
    return sorted(journal_dir.glob("run-*.jsonl"))


def resolve_journal(work_dir: Path, name: str) -> Optional[Path]:
    """Находит журнал по имени или по слову last."""
    journals = list_journals(work_dir)
    if not journals:
        return None
    if name in ("last", "последний"):
        return journals[-1]
    candidate = Path(name)
    if candidate.is_file():
        return candidate
    for journal in journals:
        if journal.name == name or journal.stem == name:
            return journal
    return None


def read_entries(path: Path) -> Iterator[dict[str, Any]]:
    with open(path, "r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
            except ValueError:
                log.warning("повреждённая строка журнала пропущена")


def undo(journal_path: Path, work_dir: Path, dry_run: bool = False) -> dict[str, int]:
    """Проигрывает журнал в обратном порядке."""
    entries = list(read_entries(journal_path))
    backup_dir = work_dir / "backup"
    counters = {"moves": 0, "tags": 0, "covers": 0, "dirs": 0, "errors": 0}

    for entry in reversed(entries):
        op = entry.get("op")
        try:
            if op == "move":
                counters["moves"] += _undo_move(entry, dry_run)
            elif op == "tags":
                counters["tags"] += _undo_tags(entry, backup_dir, dry_run)
            elif op in ("cover_file", "artist_image"):
                counters["covers"] += _undo_written_file(entry, dry_run)
            elif op == "mkdir":
                counters["dirs"] += _undo_mkdir(entry, dry_run)
            elif op == "rmdir":
                counters["dirs"] += _undo_rmdir(entry, dry_run)
        except Exception as exc:  # noqa: BLE001
            counters["errors"] += 1
            log.warning("откат операции %s не удался: %s", op, exc)

    return counters


def _undo_move(entry: dict[str, Any], dry_run: bool) -> int:
    src = Path(entry["src"])
    dst = Path(entry["dst"])
    if not dst.exists():
        return 0
    if src.exists():
        log.warning("исходный путь занят, пропускаю: %s", src)
        return 0
    if dry_run:
        return 1
    src.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(long_path(dst), long_path(src))
    return 1


def _undo_tags(entry: dict[str, Any], backup_dir: Path, dry_run: bool) -> int:
    # После отката перемещений файл снова лежит по исходному пути.
    path = Path(entry.get("src") or entry["path"])
    if not path.exists():
        alt = Path(entry["path"])
        if not alt.exists():
            # В режиме просмотра файл ещё лежит по новому пути: его вернёт
            # откат перемещения, который в реальном прогоне идёт раньше.
            return 1 if dry_run else 0
        path = alt
    if dry_run:
        return 1

    before = TagSet.from_dict(entry.get("before") or {})
    art_backup = entry.get("art_backup")
    art_bytes = None
    if art_backup:
        candidate = backup_dir / art_backup
        if candidate.exists():
            art_bytes = candidate.read_bytes()

    try:
        write_file(
            path,
            before,
            art=art_bytes,
            clear_first=True,
            drop_art=not entry.get("had_art", False),
            drop_artist_art=bool(entry.get("artist_art")),
        )
    except TagError as exc:
        log.warning("не удалось восстановить теги %s: %s", path.name, exc)
        return 0
    return 1


def _undo_written_file(entry: dict[str, Any], dry_run: bool) -> int:
    path = Path(entry["path"])
    if entry.get("existed"):
        return 0
    if not path.exists():
        return 0
    if dry_run:
        return 1
    path.unlink()
    return 1


def _undo_mkdir(entry: dict[str, Any], dry_run: bool) -> int:
    path = Path(entry["path"])
    if not path.is_dir():
        return 0
    if dry_run:
        # Папка ещё занята файлами, которые вернёт откат перемещения.
        return 1
    if any(path.iterdir()):
        return 0
    path.rmdir()
    return 1


def _undo_rmdir(entry: dict[str, Any], dry_run: bool) -> int:
    path = Path(entry["path"])
    if path.exists():
        return 0
    if dry_run:
        return 1
    path.mkdir(parents=True, exist_ok=True)
    return 1
