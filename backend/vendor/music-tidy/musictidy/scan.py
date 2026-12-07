"""Обход дерева папок и чтение тегов."""

from __future__ import annotations

import logging
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable, Iterable, Iterator, Optional

from .config import Config
from .imaging import image_size
from .models import Track
from .tags import TagError, read_file

log = logging.getLogger("musictidy.scan")


def iter_audio_files(root: Path, config: Config) -> Iterator[Path]:
    """Все поддерживаемые аудиофайлы под root, кроме пропускаемых папок."""
    extensions = {e.lower() for e in config.behavior.extensions}
    skip = {name.lower() for name in config.behavior.skip_dirs}

    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d.lower() not in skip and not d.startswith("$")]
        for filename in filenames:
            if Path(filename).suffix.lower() in extensions:
                yield Path(dirpath) / filename


def read_track(path: Path) -> Track:
    """Читает один файл. Ошибка не прерывает прогон, а попадает в Track.error."""
    track = Track(path=path)
    try:
        track.filesize = path.stat().st_size
    except OSError:
        track.filesize = 0
    try:
        tags, duration, bitrate, art = read_file(path)
    except TagError as exc:
        track.error = str(exc)
        return track
    except Exception as exc:  # noqa: BLE001
        track.error = f"неожиданная ошибка чтения: {exc}"
        return track

    track.tags = tags
    track.duration = duration
    track.bitrate = bitrate
    if art:
        track.art_len = len(art)
        track.art_dims = image_size(art)
    return track


def read_tracks(
    paths: Iterable[Path],
    config: Config,
    on_progress: Optional[Callable[[int, Path], None]] = None,
) -> tuple[list[Track], list[Track]]:
    """Читает явный список файлов.

    Возвращает пару: прочитанные треки и файлы с ошибками чтения.
    """
    files = list(paths)
    good: list[Track] = []
    bad: list[Track] = []
    workers = max(1, int(config.behavior.workers))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for index, track in enumerate(pool.map(read_track, files), start=1):
            if on_progress:
                on_progress(index, track.path)
            if track.error:
                bad.append(track)
            else:
                good.append(track)
    return good, bad


def scan_library(
    root: Path,
    config: Config,
    on_progress: Optional[Callable[[int, Path], None]] = None,
) -> tuple[list[Track], list[Track]]:
    """Сканирует библиотеку.

    Возвращает пару: прочитанные треки и файлы с ошибками чтения.
    """
    files = list(iter_audio_files(root, config))
    log.info("найдено файлов: %d", len(files))
    good, bad = read_tracks(files, config, on_progress)
    log.info("прочитано %d, с ошибками %d", len(good), len(bad))
    return good, bad


def count_audio_files(root: Path, config: Config) -> int:
    return sum(1 for _ in iter_audio_files(root, config))
