"""Индекс медиатеки: какие треки уже лежат в папке пользователя.

Медиатека часто на сетевом диске, поэтому теги читаются один раз и
хранятся в SQLite, а повторный обход только сверяет размер и время
изменения. Отпечатки считаются лениво: при сверке скачанного трека и
только для файлов того же исполнителя. Пока сеть недоступна, сверка
идёт по последнему известному состоянию.
"""

from __future__ import annotations

import logging
import os
import threading
import time
from datetime import datetime
from pathlib import Path, PurePosixPath
from typing import Any, Callable, Iterable, Literal, Optional

from musictidy.config import Config
from musictidy.scan import read_tracks
from pydantic import BaseModel

from ..db import Database
from ..downloads.models import TagGuess
from ..events import EventBus
from ..settings import SettingsStore
from .fingerprint import SAME_RECORDING, Fingerprinter, pack, similarity, unpack
from .match import LibraryTrack, Lookup

log = logging.getLogger("mymusic.collection")

# Сверка старше этого перечитывает медиатеку в фоне: файлы могли добавить мимо приложения.
STALE = 600.0
BATCH = 64
READ_WORKERS = 8
# Столько файлов исполнителя сверяется отпечатком: ближние по длительности первыми.
MAX_FINGERPRINTS = 60
# Сколько новых отпечатков считаем за одну сверку: каждый это fpcalc по сети,
# а сверка идёт в единственном воркере организации, где ждут решения пользователя.
MAX_COMPUTED = 10
# Сколько отпечатков прогреваем в фоне за обход: кэш заполняется сам, без пауз в UI.
WARM_LIMIT = 50
# Служебные папки NAS и систем: корзины, миниатюры, метаданные.
SKIP_PREFIXES = (".", "$", "@", "#")


class CollectionStatus(BaseModel):
    root: Optional[str] = None
    state: Literal["off", "scanning", "ready", "unavailable"] = "off"
    tracks: int = 0
    scanned_at: Optional[str] = None
    progress: Optional[int] = None
    total: Optional[int] = None
    message: Optional[str] = None


class DuplicateDTO(BaseModel):
    entry_id: str
    same_album: bool
    path: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None


def root_key(root: Path | str) -> str:
    return os.path.normcase(os.path.abspath(str(root)))


class _Moved(Exception):
    """Медиатеку сменили посреди обхода: результат уже никому не нужен."""


class CollectionIndex:
    def __init__(
        self,
        db: Database,
        settings: SettingsStore,
        bus: EventBus,
        fingerprinter: Callable[[], Optional[Fingerprinter]] = lambda: None,
        *,
        skip_dirs: Callable[[], Iterable[str]] = lambda: (),
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.db = db
        self.settings = settings
        self.bus = bus
        self.fingerprinter = fingerprinter
        self.skip_dirs = skip_dirs
        self.clock = clock
        self._lock = threading.Lock()
        self._wake = threading.Event()
        self._stop = threading.Event()
        self._idle = threading.Event()
        self._idle.set()
        self._thread: Optional[threading.Thread] = None
        self._key: Optional[str] = None
        self._lookup = Lookup([])
        self._checked_at: Optional[float] = None
        self._status = CollectionStatus()

    # --- Жизненный цикл ----------------------------------------------------

    def start(self) -> None:
        if self._thread is not None:
            return
        self._load(self._configured())
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="collection", daemon=True)
        self._thread.start()
        self.rescan()

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        if self._thread is not None:
            self._thread.join(timeout=5)
            self._thread = None

    def settings_changed(self, _settings: Any = None) -> None:
        configured = self._configured()
        if (root_key(configured) if configured else None) != self._key:
            self._load(configured)
            self.rescan()

    def rescan(self) -> None:
        self._idle.clear()
        self._wake.set()

    def wait_idle(self, timeout: float = 10.0) -> bool:
        """Для тестов: дождаться конца обхода."""
        return self._idle.wait(timeout)

    # --- Состояние ---------------------------------------------------------

    def status(self) -> CollectionStatus:
        with self._lock:
            return self._status.model_copy()

    def root(self) -> Optional[Path]:
        return self._configured()

    def lookup(self) -> Lookup:
        """Индекс в памяти. Давний обход повторяется в фоне, ответ не ждёт его."""
        if self._key and (self._checked_at is None or self.clock() - self._checked_at > STALE):
            self._checked_at = self.clock()
            self.rescan()
        with self._lock:
            return self._lookup

    def check(self, items: Iterable[tuple[str, TagGuess]]) -> list[DuplicateDTO]:
        """Какие из треков уже есть в медиатеке."""
        if self._key is None:
            return []
        lookup = self.lookup()
        result: list[DuplicateDTO] = []
        for entry_id, tags in items:
            found = lookup.find(tags.artist, tags.albumartist, tags.album, tags.title)
            if found is None:
                continue
            track = found.track
            result.append(DuplicateDTO(
                entry_id=entry_id, same_album=found.same_album, path=str(Path(track.path)),
                title=track.title, artist=track.artist or track.albumartist, album=track.album,
            ))
        return result

    def same_recording(self, path: Path, target: Path, root: Path, artist: Optional[str],
                       albumartist: Optional[str], duration: Optional[float] = None) -> Optional[LibraryTrack]:
        """Файл медиатеки с той же записью, что path, среди треков исполнителя и его папки."""
        if self._key is None or root_key(root) != self._key:
            return None
        fingerprint = self.fingerprinter()
        if fingerprint is None:
            return None
        lookup = self.lookup()
        candidates = {track.path: track for track in lookup.by_artist(artist, albumartist)}
        try:
            parts = target.relative_to(root).parts
        except ValueError:
            parts = ()
        if len(parts) > 1:
            for track in lookup.in_folder(parts[0]):
                candidates.setdefault(track.path, track)
        if not candidates:
            return None
        mine = fingerprint(path)
        if mine is None:
            return None
        length, values = mine
        length = length or duration or 0.0
        ordered = sorted(candidates.values(), key=lambda track: abs((track.duration or 0) - length))
        key = root_key(root)
        computed = 0
        for track in ordered[:MAX_FINGERPRINTS]:
            if length and track.duration and min(length, track.duration) < 0.5 * max(length, track.duration):
                continue
            theirs = self._cached_print(key, track)
            if theirs is None:
                # Бюджет исчерпан: остальных кандидатов сверяем только по кэшу.
                if computed >= MAX_COMPUTED:
                    continue
                computed += 1
                theirs = self._compute_print(key, root, track, fingerprint)
            if theirs and similarity(values, theirs) >= SAME_RECORDING:
                return track
        return None

    # --- Обход -------------------------------------------------------------

    def _configured(self) -> Optional[Path]:
        return self.settings.get().library.collection_path()

    def _publish(self, throttled: bool = False, **fields: Any) -> None:
        with self._lock:
            self._status = self._status.model_copy(update=fields)
            payload = self._status.model_dump(mode="json")
        if throttled:
            self.bus.publish_throttled("collection", "collection", payload)
        else:
            self.bus.publish("collection", payload, supersede="collection")

    def _load(self, root: Optional[Path]) -> None:
        """Последнее известное состояние медиатеки из базы: сверка работает сразу."""
        if root is None:
            self.db.execute("DELETE FROM collection_files")
            with self._lock:
                self._key, self._lookup = None, Lookup([])
            self._publish(root=None, state="off", tracks=0, scanned_at=None, progress=None, total=None,
                          message=None)
            return
        key = root_key(root)
        self.db.execute("DELETE FROM collection_files WHERE root != ?", (key,))
        lookup = Lookup(self._rows(key))
        with self._lock:
            self._key, self._lookup = key, lookup
        self._checked_at = None
        # Путь как в настройках: у корня сетевой папки pathlib дописывает слэш.
        self._publish(root=self.settings.get().library.collection, state="scanning", tracks=lookup.size,
                      scanned_at=None, progress=None, total=None, message=None)

    def _rows(self, key: str) -> list[LibraryTrack]:
        rows = self.db.query(
            "SELECT rel, artist, albumartist, album, title, duration FROM collection_files WHERE root = ?", (key,),
        )
        return [LibraryTrack(path=row["rel"], artist=row["artist"], albumartist=row["albumartist"],
                             album=row["album"], title=row["title"], duration=row["duration"]) for row in rows]

    def _loop(self) -> None:
        while not self._stop.is_set():
            self._wake.wait()
            self._wake.clear()
            if self._stop.is_set():
                break
            try:
                self._scan()
            except _Moved:
                pass
            except Exception:  # noqa: BLE001
                log.exception("обход медиатеки")
                self._publish(state="ready", progress=None, total=None, message="Обход медиатеки не удался")
            finally:
                if not self._wake.is_set():
                    self._idle.set()

    def _scan(self) -> None:
        root = self._configured()
        if root is None:
            return
        key = root_key(root)
        if key != self._key:
            self._load(root)
        self._checked_at = self.clock()
        if not root.is_dir():
            self._publish(state="unavailable", progress=None, total=None,
                          message=f"Медиатека не отвечает: {root}")
            return
        self._publish(state="scanning", progress=0, total=None, message=None)
        try:
            found = self._walk(root, key)
        except OSError as exc:
            self._publish(state="unavailable", progress=None, total=None,
                          message=f"Медиатека не отвечает: {exc.strerror or exc}")
            return
        known = {row["rel"]: (row["size"], row["mtime"]) for row in self.db.query(
            "SELECT rel, size, mtime FROM collection_files WHERE root = ?", (key,))}
        changed = [(rel, size, mtime) for rel, (size, mtime) in found.items() if known.get(rel) != (size, mtime)]
        gone = [rel for rel in known if rel not in found]
        with self.db.transaction() as conn:
            conn.executemany("DELETE FROM collection_files WHERE root = ? AND rel = ?", [(key, rel) for rel in gone])
        self._publish(throttled=True, progress=0, total=len(changed))
        for start in range(0, len(changed), BATCH):
            self._ensure(key)
            self._read(root, key, changed[start:start + BATCH])
            self._publish(throttled=True, progress=min(start + BATCH, len(changed)), total=len(changed))
        self._ensure(key)
        lookup = Lookup(self._rows(key))
        with self._lock:
            self._lookup = lookup
        self._publish(state="ready", tracks=lookup.size, progress=None, total=None, message=None,
                      scanned_at=datetime.now().isoformat(timespec="seconds"))
        self._warm_fingerprints(root, key)

    def _ensure(self, key: str) -> None:
        if self._stop.is_set() or self._key != key:
            raise _Moved()

    def _walk(self, root: Path, key: str) -> dict[str, tuple[int, float]]:
        config = Config()
        extensions = {ext.lower() for ext in config.behavior.extensions}
        skip = {name.casefold() for name in (*config.behavior.skip_dirs, *self.skip_dirs())}
        found: dict[str, tuple[int, float]] = {}
        stack: list[tuple[Path, PurePosixPath]] = [(root, PurePosixPath())]
        while stack:
            self._ensure(key)
            folder, prefix = stack.pop()
            try:
                with os.scandir(folder) as entries:
                    for entry in entries:
                        name = entry.name
                        if entry.is_dir(follow_symlinks=False):
                            if name.casefold() not in skip and not name.startswith(SKIP_PREFIXES):
                                stack.append((Path(entry.path), prefix / name))
                        elif os.path.splitext(name)[1].lower() in extensions:
                            stat = entry.stat(follow_symlinks=False)
                            found[str(prefix / name)] = (stat.st_size, stat.st_mtime)
            except OSError:
                if folder == root:
                    raise
                log.warning("папка медиатеки не читается: %s", folder)
        return found

    def _read(self, root: Path, key: str, batch: list[tuple[str, int, float]]) -> None:
        config = Config()
        config.behavior.workers = READ_WORKERS
        stats = {rel: (size, mtime) for rel, size, mtime in batch}
        good, bad = read_tracks([root / rel for rel, _, _ in batch], config)
        rows = []
        for track in good + bad:
            rel = track.path.relative_to(root).as_posix()
            size, mtime = stats[rel]
            tags = track.tags
            rows.append((key, rel, size, mtime, tags.artist, tags.albumartist, tags.album, tags.title,
                         track.duration or None))
        with self.db.transaction() as conn:
            conn.executemany(
                "INSERT INTO collection_files(root, rel, size, mtime, artist, albumartist, album, title, duration) "
                "VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(root, rel) DO UPDATE SET size = excluded.size, "
                "mtime = excluded.mtime, artist = excluded.artist, albumartist = excluded.albumartist, "
                "album = excluded.album, title = excluded.title, duration = excluded.duration, fingerprint = NULL",
                rows,
            )

    def _cached_print(self, key: str, track: LibraryTrack) -> Optional[list[int]]:
        """Отпечаток из базы, без обращения к файлу: сеть не трогается."""
        row = self.db.query_one("SELECT fingerprint FROM collection_files WHERE root = ? AND rel = ?",
                                (key, track.path))
        if row is None or not row["fingerprint"]:
            return None
        return unpack(row["fingerprint"])

    def _compute_print(self, key: str, root: Path, track: LibraryTrack,
                       fingerprint: Fingerprinter) -> Optional[list[int]]:
        computed = fingerprint(root / track.path)
        if computed is None:
            return None
        self.db.execute("UPDATE collection_files SET fingerprint = ? WHERE root = ? AND rel = ?",
                        (pack(computed[1]), key, track.path))
        return computed[1]

    def _warm_fingerprints(self, root: Path, key: str) -> None:
        """Прогрев кэша в потоке медиатеки, чтобы сверка не считала отпечатки при пользователе."""
        fingerprint = self.fingerprinter()
        if fingerprint is None:
            return
        rows = self.db.query(
            "SELECT rel FROM collection_files WHERE root = ? AND fingerprint IS NULL LIMIT ?", (key, WARM_LIMIT)
        )
        for row in rows:
            # Новый обход или остановка важнее прогрева: уступаем сразу.
            if self._stop.is_set() or self._wake.is_set() or self._key != key:
                return
            try:
                self._compute_print(key, root, LibraryTrack(path=row["rel"]), fingerprint)
            except Exception:  # noqa: BLE001
                log.warning("отпечаток %s не посчитан", row["rel"], exc_info=True)
