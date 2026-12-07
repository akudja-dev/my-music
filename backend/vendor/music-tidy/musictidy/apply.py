"""Применение плана: запись тегов, перемещение файлов, обложки."""

from __future__ import annotations

import logging
import os
import shutil
from pathlib import Path
from typing import Iterable, Optional

from .config import Config
from .covers import CoverService
from .imaging import normalize_jpeg
from .journal import Journal
from .models import AlbumPlan, RunStats, TrackPlan
from .naming import iter_parents_until, long_path, same_path, unique_target
from .tags import TagError, open_adapter, write_file

log = logging.getLogger("musictidy.apply")

APPLICABLE = {"auto", "chosen"}

# Заглушка вместо картинки в режиме предварительного просмотра:
# скачивать обложки ради подсчёта незачем, но счётчики должны совпадать
# с тем, что произойдёт при реальном прогоне.
DRY_ART = b"\x00"

# Фото исполнителя внутри каждого файла: 600 px хватает, файлы почти не растут.
ARTIST_ART_SIZE = 600


def _lacks_artist_art(path: Path) -> bool:
    """Формат умеет фото исполнителя, а в файле его ещё нет."""
    try:
        adapter = open_adapter(path)
    except TagError:
        return False
    return adapter.artist_art_supported and adapter.read_artist_art() is None


class Applier:
    """Выполняет операции плана и пишет журнал."""

    def __init__(
        self,
        root: Path,
        config: Config,
        journal: Journal,
        covers: Optional[CoverService],
        stats: RunStats,
    ) -> None:
        self.root = root
        self.config = config
        self.journal = journal
        self.covers = covers
        self.stats = stats
        self.dry_run = config.dry_run
        self._created_dirs: set[str] = set()

    # --- Альбом -----------------------------------------------------------

    def apply(self, plan: AlbumPlan) -> None:
        # Для неопознанной группы план строится, только если его просили:
        # переносом в unsorted_dir или чисткой имён. Пустой список здесь
        # и означает «не трогать».
        if plan.status not in APPLICABLE and not plan.track_plans:
            return

        cover_bytes = None
        if self.covers and self.config.use_covers and plan.cover_url:
            needs = any(tp.needs_art for tp in plan.track_plans) or plan.cover_target
            if needs:
                cover_bytes = DRY_ART if self.dry_run else self.covers.fetch(plan.cover_url)

        artist_art = self._artist_art(plan)
        for track_plan in plan.track_plans:
            try:
                self._apply_track(track_plan, cover_bytes, artist_art)
            except Exception as exc:  # noqa: BLE001
                self.stats.errors += 1
                log.warning("не удалось обработать %s: %s", track_plan.track.path.name, exc)

        self._write_cover_file(plan, cover_bytes)
        self._write_artist_image(plan)

    # --- Один файл --------------------------------------------------------

    def _apply_track(
        self, track_plan: TrackPlan, cover_bytes: Optional[bytes], artist_art: Optional[bytes] = None
    ) -> None:
        track = track_plan.track
        path = track.path
        write_art = bool(cover_bytes) and track_plan.needs_art
        # Фото исполнителя только туда, где его нет: повторный прогон файлы не переписывает.
        add_artist = bool(artist_art) and _lacks_artist_art(path)

        if track_plan.changes or write_art or add_artist:
            self._write_tags(track_plan, cover_bytes if write_art else None, artist_art if add_artist else None)

        if track_plan.moves:
            self._move(track_plan, path)

    def _artist_art(self, plan: AlbumPlan) -> Optional[bytes]:
        """Фото исполнителя для файлов: из artist.jpg рядом или по ссылке, не больше 600 px."""
        if not self.config.covers.embed_artist_image:
            return None
        if self.dry_run:
            return DRY_ART if (plan.artist_art_file or plan.artist_art_url) else None
        raw: Optional[bytes] = None
        if plan.artist_art_file and plan.artist_art_file.is_file():
            raw = plan.artist_art_file.read_bytes()
        elif plan.artist_art_url and self.covers:
            raw = self.covers.fetch(plan.artist_art_url)
        if not raw:
            return None
        return normalize_jpeg(
            raw,
            max_size=min(ARTIST_ART_SIZE, self.config.covers.max_size),
            quality=self.config.covers.jpeg_quality,
        )

    def _write_tags(
        self, track_plan: TrackPlan, art: Optional[bytes], artist_art: Optional[bytes] = None
    ) -> None:
        track = track_plan.track
        if self.dry_run:
            self.stats.files_tagged += 1
            if art:
                self.stats.covers_embedded += 1
            return

        art_backup = None
        had_art = track.has_art
        if art and had_art and self.config.behavior.backup_art:
            try:
                original = open_adapter(track.path).read_art()
                if original:
                    art_backup = self.journal.backup_art(original)
            except Exception:  # noqa: BLE001
                art_backup = None

        self.journal.record(
            {
                "op": "tags",
                "path": str(track.path),
                "src": str(track.path),
                "before": track.tags.to_dict(),
                "had_art": had_art,
                "art_backup": art_backup,
                # Фото исполнителя пишется только в файлы без него: откат его просто убирает.
                "artist_art": bool(artist_art),
            }
        )

        try:
            write_file(track.path, track_plan.new_tags, art=art, artist_art=artist_art)
        except TagError as exc:
            self.stats.errors += 1
            log.warning("теги не записались в %s: %s", track.path.name, exc)
            return

        self.stats.files_tagged += 1
        if art:
            self.stats.covers_embedded += 1

    def _move(self, track_plan: TrackPlan, source: Path) -> None:
        target = track_plan.target_path

        if same_path(source, target):
            if str(source) == str(target):
                return
            self._case_rename(source, target)
            return

        if target.exists():
            target = unique_target(target, set())
            track_plan.target_path = target

        if self.dry_run:
            self.stats.files_moved += 1
            return

        self._ensure_dir(target.parent)
        self.journal.record({"op": "move", "src": str(source), "dst": str(target)})
        shutil.move(long_path(source), long_path(target))
        track_plan.track.path = target
        self.stats.files_moved += 1

    def _case_rename(self, source: Path, target: Path) -> None:
        """Переименование, отличающееся только регистром, на NTFS требует двух шагов."""
        if self.dry_run:
            self.stats.files_moved += 1
            return
        temporary = source.with_name(source.name + ".mtidy-tmp")
        self.journal.record({"op": "move", "src": str(source), "dst": str(target)})
        os.replace(long_path(source), long_path(temporary))
        os.replace(long_path(temporary), long_path(target))
        self.stats.files_moved += 1

    def _ensure_dir(self, directory: Path) -> None:
        if directory.exists():
            return
        missing: list[Path] = []
        current = directory
        while not current.exists() and current.parent != current:
            missing.append(current)
            current = current.parent
        for folder in reversed(missing):
            self.journal.record({"op": "mkdir", "path": str(folder)})
            folder.mkdir(exist_ok=True)
            self._created_dirs.add(str(folder).lower())

    # --- Файлы обложек ----------------------------------------------------

    def _write_cover_file(self, plan: AlbumPlan, cover_bytes: Optional[bytes]) -> None:
        if not plan.cover_target or not cover_bytes:
            return
        if self.dry_run:
            self.stats.covers_written += 1
            return
        target = plan.cover_target
        self._ensure_dir(target.parent)
        self.journal.record(
            {"op": "cover_file", "path": str(target), "existed": target.exists()}
        )
        try:
            target.write_bytes(cover_bytes)
            self.stats.covers_written += 1
        except OSError as exc:
            self.stats.errors += 1
            log.warning("не удалось записать %s: %s", target, exc)

    def _write_artist_image(self, plan: AlbumPlan) -> None:
        if not (plan.artist_image_url and plan.artist_image_target and self.covers):
            return
        if self.dry_run:
            self.stats.artist_images += 1
            return
        data = self.covers.fetch(plan.artist_image_url)
        if not data:
            return
        target = plan.artist_image_target
        self._ensure_dir(target.parent)
        self.journal.record(
            {"op": "artist_image", "path": str(target), "existed": target.exists()}
        )
        try:
            target.write_bytes(data)
            self.stats.artist_images += 1
        except OSError as exc:
            self.stats.errors += 1
            log.warning("не удалось записать %s: %s", target, exc)

    # --- Финальная уборка -------------------------------------------------

    def cleanup_empty_dirs(
        self,
        only: Optional[Iterable[Path]] = None,
        protect: Iterable[Path] = (),
    ) -> int:
        """Удаляет папки, в которых после переноса не осталось ничего.

        Без only обходит всю библиотеку, как в CLI. С only проверяет только
        переданные папки и их родителей до корня: в долгоживущем процессе
        полный обход медленный и задел бы чужие пустые папки.
        """
        if not self.config.behavior.cleanup_empty_dirs or self.dry_run:
            return 0
        if only is None:
            return self._cleanup_everywhere()
        return self._cleanup_only(only, protect)

    def _cleanup_everywhere(self) -> int:
        removed = 0
        for dirpath, dirnames, filenames in os.walk(self.root, topdown=False):
            folder = Path(dirpath)
            if same_path(folder, self.root):
                continue
            if filenames or dirnames:
                continue
            try:
                self.journal.record({"op": "rmdir", "path": str(folder)})
                folder.rmdir()
                removed += 1
            except OSError:
                continue
        return removed

    def _cleanup_only(self, only: Iterable[Path], protect: Iterable[Path]) -> int:
        protected = {_norm(self.root)} | {_norm(Path(p)) for p in protect}
        folders: dict[str, Path] = {}
        for start in only:
            start = Path(start)
            if not _inside(start, self.root):
                continue
            for folder in iter_parents_until(start, self.root):
                folders.setdefault(_norm(folder), folder)

        removed = 0
        # Сначала самые глубокие: родитель пустеет, только когда ушли дети.
        ordered = sorted(folders.items(), key=lambda item: len(item[1].parts), reverse=True)
        for key, folder in ordered:
            if key in protected or not folder.is_dir():
                continue
            try:
                if any(folder.iterdir()):
                    continue
                self.journal.record({"op": "rmdir", "path": str(folder)})
                folder.rmdir()
                removed += 1
            except OSError:
                continue
        return removed


def _norm(path: Path) -> str:
    return os.path.normcase(os.path.abspath(str(path)))


def _inside(path: Path, root: Path) -> bool:
    """Лежит ли path внутри root (или совпадает с ним)."""
    child = _norm(path)
    parent = _norm(root).rstrip("\\/")
    return child == parent or child.startswith(parent + os.sep)
