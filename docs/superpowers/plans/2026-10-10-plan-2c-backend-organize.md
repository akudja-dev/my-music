# План 2c: организация, решения, журнал, точка входа

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Скачанное само раскладывается по библиотеке через music-tidy, спорные группы ждут решения и переживают перезапуск, входящие разбираются вручную, разбор папки идёт по шагам, всё откатывается по журналу; бэкенд запускается командой `python -m mymusic` и сообщает оболочке порт.

**Architecture:** Пакет `mymusic/organize`. `TaskQueue` выполняет задачи в одном потоке по приоритетам. `OrganizerService` строит конфиг music-tidy из настроек, держит общие `Clients` и `ChoiceStore`, организует задания загрузки, ведёт решения (`DecisionStore`), записи прогонов (`RunStore`), входящие, журнал, прогноз. `ManualRuns` разбирает папку шагами по группе. Маршруты в `api/organize_api.py`. `__main__.py` поднимает uvicorn на заранее открытом сокете.

**Tech Stack:** musictidy.engine (план 1), FastAPI, uvicorn, send2trash, pytest.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, разделы 1 (процессы), 3 (прогноз), 4, 6 (API, ошибки).

**Окружение:** команды из `E:\Claude_projects\my-music\backend`, тесты `.\.venv\Scripts\python.exe -m pytest -q`. Планы 2a и 2b выполнены.

## Global Constraints

- Запись на диск только из рабочего потока организации; ручной разбор не держит поток дольше одной группы.
- Организация свежескачанного использует `covers.replace_existing = True`, ручной разбор нет.
- `_inbox` и `.tmp` всегда в `skip_dirs`; уборка папок никогда не трогает корень библиотеки и `_inbox`.
- Пустые журналы (без операций) удаляются, в список прогонов не попадают.
- Тесты не ходят в сеть: опознание подменяется, обложки и Last.fm в тестах выключены настройками.
- Бэкенд без токена не стартует (код 2). Код 75 означает «перезапустите меня».
- Комментарии и сообщения по-русски, без длинных тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Приложение перезапустили, пока спорная группа ждала решения: решение принимается после повторного разбора, кэш не нужен.
2. Пользователь удалил файлы спорной группы из входящих вручную: детали и решение отвечают понятной ошибкой, решение помечается устаревшим.
3. Откат прогона загрузки: файлы возвращаются во входящие, пути в истории и статус задания тоже.
4. Разбор большой папки идёт, а пользователь нажал «Выбрать» в другой спорной группе: его задача выполняется между шагами разбора, не ждёт конца.
5. Путь из запроса «в корзину» указывает за пределы входящих: отказ, ничего не удалено.

---

### Task 1: Основа: конфиг, хранилища, очередь, модели

**Files:**
- Create: `backend/mymusic/organize/__init__.py`, `backend/mymusic/organize/config.py`, `backend/mymusic/organize/store.py`, `backend/mymusic/organize/queue.py`, `backend/mymusic/organize/dto.py`
- Modify: `backend/mymusic/downloads/store.py` (методы `items_by_paths`, `job_ids_with_organize_state`, `item_by_file` через `items_by_paths`), `backend/mymusic/downloads/manager.py` (функция `planned_tags`, `create_job` через неё)
- Test: `backend/tests/test_organize_basics.py`

**Interfaces:**
- Produces:
  - `build_config(settings, paths, secrets, *, fpcalc=None, for_downloads=False, mode="normal", covers=True, lastfm=None, fingerprint=None) -> musictidy.config.Config`; `FALLBACK_CONTACT`.
  - `DecisionRecord(group_id, job_id, files, title, created_at, state)`, `DecisionStore(db)`: `add`, `get`, `pending`, `pending_for_job`, `set_state`; `RunRecord(journal, source, job_id, title, root, created_at, counts, undone_at)`, `RunStore(db)`: `add`, `get`, `all`, `mark_undone`.
  - `TaskQueue(on_busy=None)`: `start`, `stop`, `submit(priority, label, fn) -> Future`, `pending()`; константы `PRIORITY_USER=0`, `PRIORITY_DOWNLOAD=10`, `PRIORITY_APPLY=20`, `PRIORITY_ANALYZE=50`.
  - DTO: `FileDTO`, `TrackRefDTO`, `MappingDTO`, `CandidateDTO`, `ChangeDTO`, `TrackPlanDTO`, `PlanDTO`, `GroupDTO`, `InboxFileDTO`, `DecisionSummary`, `ResolveResultDTO`, `JournalDTO`, `JournalEntryDTO`, `JournalDetailDTO`, `ProblemDTO`, `RunDTO`, `ApplyDTO`, `PredictedTrackDTO`, `PredictionDTO`; запросы `ChoiceRequest(kind, value)`, `PathsRequest`, `ReidentifyRequest`, `RunRequest`, `RunResolveRequest`, `RunApplyRequest`, `UndoRequest`, `PredictRequest`; функции `relative`, `file_dto`, `candidate_dto`, `plan_dto`, `group_dto`.
  - `JobStore.items_by_paths(paths) -> dict[normcase_path, JobItem]`, `JobStore.job_ids_with_organize_state(states) -> list[str]`.
  - `planned_tags(probe, chosen, mode, overrides, album_override) -> (album | None, list[TagGuess])`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_organize_basics.py`

```python
"""Основа организации: конфиг music-tidy, хранилища, очередь, модели."""

from __future__ import annotations

import os
import threading
from pathlib import Path

import pytest

from musictidy.engine import GroupResult
from musictidy.models import AlbumCandidate, AlbumPlan, MBTrack, ReleaseMatch, TagSet, Track, TrackPlan
from mymusic.db import Database
from mymusic.downloads.manager import planned_tags
from mymusic.downloads.models import Entry, ProbeResult, TagGuess
from mymusic.downloads.store import JobStore
from mymusic.keystore import MemorySecretStore
from mymusic.organize.config import FALLBACK_CONTACT, build_config
from mymusic.organize.dto import group_dto
from mymusic.organize.queue import TaskQueue
from mymusic.organize.store import DecisionStore, RunStore
from mymusic.settings import Settings


class TestConfig:
    def test_maps_settings(self, paths):
        settings = Settings()
        settings.library.track_file = "{track} {title}"
        settings.library.inbox_name = "_in"
        settings.organize.auto_accept = 0.9
        settings.organize.contact_email = "me@example.com"
        secrets = MemorySecretStore({"acoustid_api_key": "acid", "lastfm_api_key": "lfm"})
        config = build_config(settings, paths, secrets, for_downloads=True)
        assert config.work_dir == paths.musictidy and config.bin_dir == paths.tools
        assert config.paths.track_file == "{track} {title}"
        assert config.matching.auto_accept == 0.9
        assert config.covers.replace_existing is True
        assert "_in" in config.behavior.skip_dirs and ".tmp" in config.behavior.skip_dirs
        assert config.credentials.acoustid_api_key == "acid"
        assert "me@example.com" in config.user_agent
        assert config.dry_run is False and config.remember_choices is True

    def test_manual_run_keeps_existing_art(self, paths):
        config = build_config(Settings(), paths, MemorySecretStore(), for_downloads=False)
        assert config.covers.replace_existing is False
        assert FALLBACK_CONTACT in config.user_agent

    def test_modes(self, paths):
        settings = Settings()
        settings.organize.use_fingerprint = False
        rename = build_config(settings, paths, MemorySecretStore(), mode="rename_only")
        assert rename.rename_only and not (rename.use_lastfm or rename.use_fingerprint or rename.use_covers)
        fp = build_config(settings, paths, MemorySecretStore(), mode="fingerprint_only")
        assert fp.fingerprint_only and fp.use_fingerprint

    def test_fpcalc_path_exported(self, paths, monkeypatch):
        monkeypatch.delenv("FPCALC", raising=False)
        build_config(Settings(), paths, MemorySecretStore(), fpcalc="C:/tools/fpcalc.exe")
        assert os.environ["FPCALC"] == "C:/tools/fpcalc.exe"


@pytest.fixture()
def db(tmp_path):
    database = Database(tmp_path / "app.db")
    yield database
    database.close()


def test_decision_store(db):
    store = DecisionStore(db)
    store.add("g1", "job1", ["C:/a.mp3"], "Band - Song")
    store.add("g2", None, ["C:/b.mp3"], "Other")
    assert [r.group_id for r in store.pending()] == ["g1", "g2"]
    assert [r.group_id for r in store.pending_for_job("job1")] == ["g1"]
    store.set_state("g1", "resolved")
    assert store.get("g1").state == "resolved"
    assert store.get("g2").files == ["C:/b.mp3"]
    assert store.get("missing") is None


def test_run_store(db):
    store = RunStore(db)
    store.add("run-1.jsonl", "download", "job1", "Song", "C:/Music", {"files_moved": 1})
    record = store.get("run-1.jsonl")
    assert (record.source, record.counts["files_moved"], record.undone_at) == ("download", 1, None)
    store.mark_undone("run-1.jsonl")
    assert store.get("run-1.jsonl").undone_at is not None
    assert [r.journal for r in store.all()] == ["run-1.jsonl"]


class TestQueue:
    def test_priority_order(self):
        queue = TaskQueue()
        queue.start()
        gate = threading.Event()
        order = []
        queue.submit(50, "blocker", lambda: gate.wait(2))
        low = queue.submit(50, "low", lambda: order.append("low"))
        high = queue.submit(0, "high", lambda: order.append("high"))
        gate.set()
        low.result(2)
        high.result(2)
        queue.stop()
        assert order == ["high", "low"]

    def test_exception_goes_to_future(self):
        queue = TaskQueue()
        queue.start()
        future = queue.submit(0, "boom", lambda: 1 / 0)
        assert isinstance(future.exception(2), ZeroDivisionError)
        queue.stop()

    def test_busy_callback(self):
        labels = []
        queue = TaskQueue(on_busy=labels.append)
        queue.start()
        queue.submit(0, "work", lambda: None).result(2)
        queue.stop()
        assert "work" in labels and labels[-1] is None

    def test_stop_cancels_pending(self):
        queue = TaskQueue()
        queue.start()
        gate = threading.Event()
        queue.submit(0, "blocker", lambda: gate.wait(0.5))
        waiting = queue.submit(10, "later", lambda: "never")
        queue.stop()
        gate.set()
        assert waiting.cancelled() or waiting.done()


def test_group_dto(tmp_path):
    root = tmp_path / "Music"
    track = Track(path=root / "_inbox" / "a.mp3", duration=200.0, tags=TagSet(title="Dogs", artist="Pink Floyd"))
    candidate = AlbumCandidate(key="k", tracks=[track], source_dir=root / "_inbox", guessed_artist="Pink Floyd")
    match = ReleaseMatch(
        release_id="r1", releasegroup_id="g1", title="Animals", artist="Pink Floyd", artist_id=None,
        date="1977-01-23", country="GB", status="Official", track_count=1, score=0.93,
        breakdown={"titles": 1.0},
        tracks=[MBTrack(position=1, disc=1, title="Dogs", length_ms=198000, recording_id=None,
                        artist="Pink Floyd", artist_id=None)],
        mapping={0: 0},
    )
    target = root / "Pink Floyd" / "Animals (1977)" / "01 - Dogs.mp3"
    plan = AlbumPlan(candidate=candidate, match=match, status="auto",
                     track_plans=[TrackPlan(track=track, target_path=target,
                                            new_tags=TagSet(title="Dogs", album="Animals"),
                                            changes={"album": (None, "Animals")}, needs_art=True)])
    dto = group_dto(GroupResult("gid", candidate, "auto", None, [match], plan), root, job_id="job1")
    assert dto.title == "Pink Floyd - Dogs"
    assert dto.match.cover_url == "https://coverartarchive.org/release/r1/front-250"
    assert dto.match.musicbrainz_url == "https://musicbrainz.org/release/r1"
    assert dto.match.mapping[0].duration_diff == 2.0
    assert dto.plan.tracks[0].target_relative == str(Path("Pink Floyd") / "Animals (1977)" / "01 - Dogs.mp3")
    assert dto.plan.tracks[0].changes[0].model_dump() == {"field": "album", "old": None, "new": "Animals"}
    assert dto.plan.target_dir == str(Path("Pink Floyd") / "Animals (1977)")
    assert dto.applicable is True and dto.job_id == "job1"


def test_planned_tags():
    entries = [Entry(id="a", url="u1", extractor="Youtube", title="A", index=1, tags=TagGuess(title="A", artist="X")),
               Entry(id="b", url="u2", extractor="Youtube", title="B", index=2, tags=TagGuess(title="B", artist="X"))]
    probe = ProbeResult(probe_id="p", kind="playlist", source_url="s", extractor="YoutubeTab", title="LP",
                        uploader="X", album=TagGuess(album="LP", albumartist="X", year=2001), entries=entries)
    album, tags = planned_tags(probe, entries, "album", {"b": TagGuess(title="B (Live)")}, None)
    assert album.album == "LP"
    assert [(t.title, t.tracknumber, t.tracktotal, t.album) for t in tags] == [
        ("A", 1, 2, "LP"), ("B (Live)", 2, 2, "LP")]
    _, plain = planned_tags(probe, entries, "tracks", {}, None)
    assert plain[0].album is None and plain[0].tracknumber is None


def test_items_by_paths(db, tmp_path):
    store = JobStore(db)
    path = tmp_path / "x.mp3"
    store.insert({"id": "j", "created_at": "t", "updated_at": "t", "source_url": "s", "title": "T", "subtitle": None,
                  "thumbnail": None, "kind": "single", "mode": "tracks", "options": "{}", "album": None,
                  "folder": "", "state": "done"},
                 [{"id": "i", "job_id": "j", "idx": 1, "url": "u", "tags": "{}", "state": "done",
                   "file_path": str(path)}])
    found = store.items_by_paths([str(path).upper()])
    assert [item.id for item in found.values()] == ["i"]
    store.update_job("j", organize_state="pending")
    assert store.job_ids_with_organize_state(["pending", "running"]) == ["j"]
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_organize_basics.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.organize'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/organize/__init__.py`

```python
"""Организация библиотеки поверх music-tidy."""
```

**File:** `backend/mymusic/organize/config.py`

```python
"""Конфигурация music-tidy из настроек приложения."""

from __future__ import annotations

import os
from typing import Optional

from musictidy.config import Config, Credentials

from ..keystore import SecretStore
from ..paths import AppPaths
from ..settings import Settings

# MusicBrainz просит указывать контакт в User-Agent; без настройки хотя бы имя приложения.
FALLBACK_CONTACT = "mymusic-desktop"
PATH_TEMPLATES = ("album_dir", "compilation_dir", "track_file", "multidisc_file", "loose_dir", "loose_file")


def build_config(
    settings: Settings,
    paths: AppPaths,
    secrets: SecretStore,
    *,
    fpcalc: Optional[str] = None,
    for_downloads: bool = False,
    mode: str = "normal",
    covers: bool = True,
    lastfm: Optional[bool] = None,
    fingerprint: Optional[bool] = None,
) -> Config:
    library, organize = settings.library, settings.organize
    config = Config(work_dir=paths.musictidy, bin_dir=paths.tools)
    for name in PATH_TEMPLATES:
        setattr(config.paths, name, getattr(library, name))
    config.matching.auto_accept = organize.auto_accept
    config.matching.ask_below = organize.ask_below
    config.covers.embed = organize.embed_covers
    config.covers.save_file = organize.save_cover_file
    config.covers.artist_image = organize.artist_image
    config.covers.min_size = organize.cover_min_size
    config.covers.max_size = organize.cover_max_size
    # У свежескачанного встроена миниатюра ролика: её заменяем официальной.
    config.covers.replace_existing = for_downloads
    skip = list(config.behavior.skip_dirs)
    for extra in (library.inbox_name, ".tmp"):
        if extra not in skip:
            skip.append(extra)
    config.behavior.skip_dirs = skip
    config.behavior.move_unmatched = False
    use_lastfm = organize.use_lastfm if lastfm is None else lastfm
    use_fingerprint = organize.use_fingerprint if fingerprint is None else fingerprint
    config.behavior.lastfm_genres = use_lastfm
    config.network.contact_email = organize.contact_email.strip() or FALLBACK_CONTACT
    config.credentials = Credentials(
        lastfm_api_key=secrets.get("lastfm_api_key") or "",
        acoustid_api_key=secrets.get("acoustid_api_key") or "",
    )
    config.dry_run = False
    config.assume_yes = False
    config.remember_choices = True
    config.use_covers = covers and (organize.embed_covers or organize.save_cover_file)
    config.use_lastfm = use_lastfm
    config.fingerprint_only = mode == "fingerprint_only"
    config.use_fingerprint = use_fingerprint or config.fingerprint_only
    config.rename_only = mode == "rename_only"
    if config.rename_only:
        config.use_fingerprint = False
        config.use_lastfm = False
        config.use_covers = False
    if fpcalc:
        # Fingerprinter music-tidy сначала смотрит переменную FPCALC.
        os.environ["FPCALC"] = fpcalc
    return config
```

**File:** `backend/mymusic/organize/store.py`

```python
"""Спорные группы и записи о прогонах организации в SQLite."""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Optional

from ..db import Database


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


@dataclass
class DecisionRecord:
    group_id: str
    job_id: Optional[str]
    files: list[str]
    title: Optional[str]
    created_at: str
    state: str


class DecisionStore:
    def __init__(self, db: Database) -> None:
        self.db = db

    def add(self, group_id: str, job_id: Optional[str], files: list[str], title: Optional[str]) -> None:
        self.db.execute(
            "INSERT OR REPLACE INTO decisions(group_id, job_id, files, title, created_at, state) "
            "VALUES(?, ?, ?, ?, ?, 'pending')",
            (group_id, job_id, json.dumps(files, ensure_ascii=False), title, _now()),
        )

    def get(self, group_id: str) -> Optional[DecisionRecord]:
        row = self.db.query_one("SELECT * FROM decisions WHERE group_id = ?", (group_id,))
        return self._record(row) if row else None

    def pending(self) -> list[DecisionRecord]:
        rows = self.db.query("SELECT * FROM decisions WHERE state = 'pending' ORDER BY created_at, group_id")
        return [self._record(row) for row in rows]

    def pending_for_job(self, job_id: str) -> list[DecisionRecord]:
        rows = self.db.query(
            "SELECT * FROM decisions WHERE state = 'pending' AND job_id = ? ORDER BY created_at", (job_id,)
        )
        return [self._record(row) for row in rows]

    def set_state(self, group_id: str, state: str) -> None:
        self.db.execute("UPDATE decisions SET state = ? WHERE group_id = ?", (state, group_id))

    @staticmethod
    def _record(row) -> DecisionRecord:
        return DecisionRecord(
            group_id=row["group_id"], job_id=row["job_id"], files=json.loads(row["files"]),
            title=row["title"], created_at=row["created_at"], state=row["state"],
        )


@dataclass
class RunRecord:
    journal: str
    source: str
    job_id: Optional[str]
    title: Optional[str]
    root: Optional[str]
    created_at: str
    counts: dict[str, Any]
    undone_at: Optional[str]


class RunStore:
    def __init__(self, db: Database) -> None:
        self.db = db

    def add(self, journal: str, source: str, job_id: Optional[str], title: Optional[str],
            root: Optional[str], counts: dict[str, Any]) -> None:
        self.db.execute(
            "INSERT OR REPLACE INTO runs(journal, source, job_id, title, root, created_at, counts, undone_at) "
            "VALUES(?, ?, ?, ?, ?, ?, ?, NULL)",
            (journal, source, job_id, title, root, _now(), json.dumps(counts, ensure_ascii=False)),
        )

    def get(self, journal: str) -> Optional[RunRecord]:
        row = self.db.query_one("SELECT * FROM runs WHERE journal = ?", (journal,))
        return self._record(row) if row else None

    def all(self) -> list[RunRecord]:
        return [self._record(row) for row in self.db.query("SELECT * FROM runs ORDER BY created_at DESC, journal DESC")]

    def mark_undone(self, journal: str) -> None:
        self.db.execute("UPDATE runs SET undone_at = ? WHERE journal = ?", (_now(), journal))

    @staticmethod
    def _record(row) -> RunRecord:
        return RunRecord(
            journal=row["journal"], source=row["source"], job_id=row["job_id"], title=row["title"],
            root=row["root"], created_at=row["created_at"],
            counts=json.loads(row["counts"]) if row["counts"] else {}, undone_at=row["undone_at"],
        )
```

**File:** `backend/mymusic/organize/queue.py`

```python
"""Однопоточная очередь задач организации с приоритетами.

Запись на диск должна идти последовательно, чтобы журналы оставались
линейными, а MusicBrainz всё равно отвечает не чаще раза в секунду.
Меньшее число приоритета выполняется раньше.
"""

from __future__ import annotations

import itertools
import logging
import queue
import threading
from concurrent.futures import Future
from typing import Any, Callable, Optional

log = logging.getLogger("mymusic.organize.queue")

PRIORITY_USER = 0
PRIORITY_DOWNLOAD = 10
PRIORITY_APPLY = 20
PRIORITY_ANALYZE = 50


class TaskQueue:
    def __init__(self, on_busy: Optional[Callable[[Optional[str]], None]] = None) -> None:
        self.on_busy = on_busy
        self._queue: queue.PriorityQueue = queue.PriorityQueue()
        self._seq = itertools.count()
        self._thread: Optional[threading.Thread] = None
        self.current: Optional[str] = None

    def start(self) -> None:
        if self._thread is not None:
            return
        self._thread = threading.Thread(target=self._loop, name="organizer", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 10.0) -> None:
        if self._thread is None:
            return
        self._queue.put((-1, next(self._seq), "stop", None, None))
        self._thread.join(timeout=timeout)
        self._thread = None
        while True:
            try:
                _, _, _, _, future = self._queue.get_nowait()
            except queue.Empty:
                break
            if future is not None:
                future.cancel()

    def submit(self, priority: int, label: str, fn: Callable[[], Any]) -> Future:
        future: Future = Future()
        self._queue.put((priority, next(self._seq), label, fn, future))
        return future

    def pending(self) -> int:
        return self._queue.qsize()

    def _loop(self) -> None:
        while True:
            _, _, label, fn, future = self._queue.get()
            if fn is None:
                break
            if not future.set_running_or_notify_cancel():
                continue
            self.current = label
            self._notify(label)
            try:
                future.set_result(fn())
            except BaseException as exc:  # noqa: BLE001
                log.debug("задача %s завершилась ошибкой: %s", label, exc)
                future.set_exception(exc)
            finally:
                self.current = None
                if self._queue.empty():
                    self._notify(None)

    def _notify(self, label: Optional[str]) -> None:
        if self.on_busy is None:
            return
        try:
            self.on_busy(label)
        except Exception:  # noqa: BLE001
            log.exception("обработчик занятости очереди упал")
```

**File:** `backend/mymusic/organize/dto.py`

```python
"""Модели организации для API и событий, преобразование из music-tidy."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

from musictidy.engine import GroupResult, describe
from musictidy.models import AlbumCandidate, AlbumPlan, ReleaseMatch, Track

from ..downloads.models import TagGuess
from ..models import AudioFormat

CAA_THUMB = "https://coverartarchive.org/release/{id}/front-250"
MB_RELEASE = "https://musicbrainz.org/release/{id}"


class FileDTO(BaseModel):
    path: str
    name: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    tracknumber: Optional[int] = None
    duration: float = 0.0
    has_art: bool = False


class TrackRefDTO(BaseModel):
    position: int
    disc: int
    title: str
    length: Optional[float] = None
    artist: Optional[str] = None


class MappingDTO(BaseModel):
    file_index: int
    track_index: int
    duration_diff: Optional[float] = None


class CandidateDTO(BaseModel):
    release_id: str
    title: str
    artist: str
    date: Optional[str] = None
    year: Optional[int] = None
    original_year: Optional[int] = None
    country: Optional[str] = None
    status: Optional[str] = None
    albumtype: Optional[str] = None
    label: Optional[str] = None
    catalognumber: Optional[str] = None
    track_count: int = 0
    disc_count: int = 1
    score: float = 0.0
    breakdown: dict[str, float] = Field(default_factory=dict)
    cover_url: Optional[str] = None
    musicbrainz_url: Optional[str] = None
    tracks: list[TrackRefDTO] = Field(default_factory=list)
    mapping: list[MappingDTO] = Field(default_factory=list)


class ChangeDTO(BaseModel):
    field: str
    old: Any = None
    new: Any = None


class TrackPlanDTO(BaseModel):
    source: str
    target: str
    target_relative: str
    moves: bool
    changes: list[ChangeDTO] = Field(default_factory=list)
    new_art: bool = False


class PlanDTO(BaseModel):
    cover_url: Optional[str] = None
    cover_source: Optional[str] = None
    target_dir: Optional[str] = None
    tracks: list[TrackPlanDTO] = Field(default_factory=list)
    files_moved: int = 0
    tags_changed: int = 0


class GroupDTO(BaseModel):
    group_id: str
    status: str
    reason: Optional[str] = None
    title: str
    source_dir: str
    files: list[FileDTO] = Field(default_factory=list)
    alternatives: list[CandidateDTO] = Field(default_factory=list)
    match: Optional[CandidateDTO] = None
    plan: Optional[PlanDTO] = None
    applicable: bool = False
    applied: bool = False
    job_id: Optional[str] = None


class InboxFileDTO(BaseModel):
    path: str
    relative: str
    name: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    duration: float = 0.0
    size: int = 0
    has_art: bool = False
    modified: str
    job_id: Optional[str] = None
    source_url: Optional[str] = None
    note: Optional[str] = None
    pending_decision: Optional[str] = None


class DecisionSummary(BaseModel):
    group_id: str
    job_id: Optional[str] = None
    title: str
    files: list[str]
    created_at: str
    thumbnail: Optional[str] = None


class ResolveResultDTO(BaseModel):
    group: GroupDTO
    journal: Optional[str] = None


class JournalDTO(BaseModel):
    name: str
    created_at: str
    source: str
    title: Optional[str] = None
    job_id: Optional[str] = None
    root: Optional[str] = None
    counts: dict[str, Any] = Field(default_factory=dict)
    undone_at: Optional[str] = None


class JournalEntryDTO(BaseModel):
    op: str
    src: Optional[str] = None
    dst: Optional[str] = None
    path: Optional[str] = None


class JournalDetailDTO(BaseModel):
    journal: JournalDTO
    entries: list[JournalEntryDTO]
    truncated: bool = False


class ProblemDTO(BaseModel):
    code: str
    message: str
    fatal: bool = False


class RunDTO(BaseModel):
    id: str
    root: str
    mode: str
    state: str
    error: Optional[str] = None
    created_at: str
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    problems: list[ProblemDTO] = Field(default_factory=list)
    summary: dict[str, int] = Field(default_factory=dict)
    groups: list[GroupDTO] = Field(default_factory=list)
    unreadable: list[str] = Field(default_factory=list)
    journals: list[str] = Field(default_factory=list)


class ApplyDTO(BaseModel):
    journal: Optional[str] = None
    applied: list[str] = Field(default_factory=list)
    missing: list[str] = Field(default_factory=list)
    files_moved: int = 0
    files_tagged: int = 0
    covers_embedded: int = 0
    cancelled: bool = False


class PredictedTrackDTO(BaseModel):
    entry_id: str
    target_relative: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    albumartist: Optional[str] = None
    year: Optional[int] = None
    tracknumber: Optional[int] = None


class PredictionDTO(BaseModel):
    status: str
    match: Optional[CandidateDTO] = None
    alternatives: list[CandidateDTO] = Field(default_factory=list)
    cover_url: Optional[str] = None
    tracks: list[PredictedTrackDTO] = Field(default_factory=list)


Mode = Literal["normal", "fingerprint_only", "rename_only"]


class ChoiceRequest(BaseModel):
    kind: Literal["release", "musicbrainz", "skip", "accept"]
    value: Optional[str] = None


class PathsRequest(BaseModel):
    paths: list[str] = Field(min_length=1)


class ReidentifyRequest(PathsRequest):
    mode: Mode = "normal"


class RunRequest(BaseModel):
    root: str
    mode: Mode = "normal"
    covers: bool = True
    lastfm: Optional[bool] = None
    fingerprint: Optional[bool] = None


class RunResolveRequest(ChoiceRequest):
    group_id: str


class RunApplyRequest(BaseModel):
    group_ids: list[str] = Field(min_length=1)


class UndoRequest(BaseModel):
    dry_run: bool = False


class PredictRequest(BaseModel):
    probe_id: str
    entry_ids: list[str] = Field(default_factory=list)
    mode: Literal["album", "tracks"] = "tracks"
    format: AudioFormat = "original"
    overrides: dict[str, TagGuess] = Field(default_factory=dict)
    album_override: Optional[TagGuess] = None


def relative(path: Path, root: Path) -> str:
    try:
        return str(Path(path).relative_to(root))
    except ValueError:
        return str(path)


def _json_safe(value: Any) -> Any:
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    return str(value)


def file_dto(track: Track) -> FileDTO:
    tags = track.tags
    return FileDTO(
        path=str(track.path), name=track.path.name, title=tags.title, artist=tags.artist or tags.albumartist,
        album=tags.album, tracknumber=tags.tracknumber, duration=round(track.duration or 0.0, 1),
        has_art=track.has_art,
    )


def candidate_dto(match: ReleaseMatch, candidate: Optional[AlbumCandidate] = None) -> CandidateDTO:
    tracks = [
        TrackRefDTO(position=item.position, disc=item.disc, title=item.title,
                    length=item.length_ms / 1000 if item.length_ms else None, artist=item.artist)
        for item in match.tracks
    ]
    mapping: list[MappingDTO] = []
    if candidate is not None:
        for file_index, track_index in sorted(match.mapping.items()):
            local = candidate.tracks[file_index] if file_index < len(candidate.tracks) else None
            remote = match.tracks[track_index] if track_index < len(match.tracks) else None
            diff = None
            if local and remote and remote.length_ms and local.duration:
                diff = round(local.duration - remote.length_ms / 1000, 1)
            mapping.append(MappingDTO(file_index=file_index, track_index=track_index, duration_diff=diff))
    has_release = bool(match.release_id)
    return CandidateDTO(
        release_id=match.release_id, title=match.title, artist=match.artist, date=match.date,
        year=match.year, original_year=match.original_year, country=match.country, status=match.status,
        albumtype=match.albumtype, label=match.label, catalognumber=match.catalognumber,
        track_count=match.track_count or len(match.tracks), disc_count=match.disc_count,
        score=round(match.score, 4), breakdown={key: round(value, 4) for key, value in match.breakdown.items()},
        cover_url=CAA_THUMB.format(id=match.release_id) if has_release else None,
        musicbrainz_url=MB_RELEASE.format(id=match.release_id) if has_release else None,
        tracks=tracks, mapping=mapping,
    )


def plan_dto(plan: AlbumPlan, root: Path) -> PlanDTO:
    tracks = []
    for track_plan in plan.track_plans:
        changes = [ChangeDTO(field=name, old=_json_safe(old), new=_json_safe(new))
                   for name, (old, new) in sorted(track_plan.changes.items())]
        tracks.append(TrackPlanDTO(
            source=str(track_plan.track.path), target=str(track_plan.target_path),
            target_relative=relative(track_plan.target_path, root), moves=track_plan.moves,
            changes=changes, new_art=track_plan.needs_art,
        ))
    target_dir = relative(plan.track_plans[0].target_path.parent, root) if plan.track_plans else None
    return PlanDTO(
        cover_url=plan.cover_url, cover_source=plan.cover_source, target_dir=target_dir, tracks=tracks,
        files_moved=sum(1 for item in tracks if item.moves),
        tags_changed=sum(1 for item in tracks if item.changes),
    )


def group_dto(group: GroupResult, root: Path, job_id: Optional[str] = None, applied: bool = False) -> GroupDTO:
    candidate = group.candidate
    return GroupDTO(
        group_id=group.group_id, status=group.status, reason=group.reason, title=describe(candidate),
        source_dir=str(candidate.source_dir), files=[file_dto(track) for track in candidate.tracks],
        alternatives=[candidate_dto(match, candidate) for match in group.alternatives],
        match=candidate_dto(group.match, candidate) if group.match else None,
        plan=plan_dto(group.plan, root) if group.plan else None,
        applicable=group.applicable, applied=applied, job_id=job_id,
    )
```

`backend/mymusic/downloads/store.py`: заменить метод `item_by_file` на три метода:

```python
    def items_by_paths(self, paths: Iterable[str]) -> dict[str, JobItem]:
        """Треки по путям файлов (file_path или final_path). Ключ: нормализованный путь."""
        wanted = {_normcase(path) for path in paths}
        found: dict[str, JobItem] = {}
        if not wanted:
            return found
        rows = self.db.query("SELECT * FROM job_items WHERE file_path IS NOT NULL OR final_path IS NOT NULL")
        for row in rows:
            for column in ("file_path", "final_path"):
                value = row[column]
                if value and _normcase(value) in wanted and _normcase(value) not in found:
                    found[_normcase(value)] = self._to_item(row)
        return found

    def item_by_file(self, path: str) -> Optional[JobItem]:
        return self.items_by_paths([path]).get(_normcase(path))

    def job_ids_with_organize_state(self, states: Iterable[str]) -> list[str]:
        states = list(states)
        marks = ", ".join("?" for _ in states)
        rows = self.db.query(f"SELECT id FROM jobs WHERE organize_state IN ({marks}) ORDER BY created_at", tuple(states))
        return [row["id"] for row in rows]
```

`backend/mymusic/downloads/manager.py`: добавить перед классом `DownloadManager` функцию

```python
def planned_tags(
    probe: Any,
    chosen: list[Any],
    mode: str,
    overrides: dict[str, TagGuess],
    album_override: Optional[TagGuess],
) -> tuple[Optional[TagGuess], list[TagGuess]]:
    """Теги выбранных треков: угаданные, поверх них альбом, поверх правки пользователя."""
    album: Optional[TagGuess] = None
    if mode == "album" and probe.kind == "playlist":
        album = (probe.album or TagGuess(album=probe.title, albumartist=probe.uploader)).merged(album_override)
    total = len(probe.entries)
    result: list[TagGuess] = []
    for position, entry in enumerate(chosen, 1):
        tags = entry.tags
        if album:
            tags = tags.merged(TagGuess(
                album=album.album, albumartist=album.albumartist, year=album.year,
                tracknumber=entry.index or position, tracktotal=total,
            ))
        result.append(tags.merged(overrides.get(entry.id)))
    return album, result
```

и в `create_job` заменить вычисление `album_mode`, `album` и цикл тегов на вызов этой функции: блок от `album_mode = request.mode == "album" and probe.kind == "playlist"` до конца цикла `for position, entry in enumerate(chosen, 1):` переписать так, чтобы `album, tag_list = planned_tags(probe, chosen, request.mode, request.overrides, request.album_override)`, `album_mode = album is not None`, а в цикле `for position, (entry, tags) in enumerate(zip(chosen, tag_list), 1):` использовались готовые `tags`. Остальное (`folder`, словари треков, заголовок задания) без изменений.

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят (в том числе прежние тесты менеджера загрузок).

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic backend/tests
git commit -m "Add organizer foundations: config, stores, task queue, DTOs"
```

---

### Task 2: Сервис организации

**Files:**
- Create: `backend/mymusic/organize/service.py`, `backend/mymusic/organize/runs.py` (заготовка `ManualRuns` с `dispose_all`, полная в Task 3)
- Test: `backend/tests/test_organizer.py`, `backend/tests/organize_fakes.py`

**Interfaces:**
- Consumes: Task 1, `JobStore`, `EventBus`, `ToolsService.fpcalc_path()`, `Prober.get`, `planned_tags`, `to_tagset`, musictidy `Engine`, `Clients`, `ChoiceStore`, `journals`, `undo_run`, `read_entries`, `group_tracks`, `choice_key`, `iter_audio_files`, `read_tracks`.
- Produces: `OrganizerService(*, settings, secrets, tools, paths, db, bus, jobs, prober=None, engine_factory=None)` с атрибутами `decisions`, `runs`, `queue`, `manual`, `engine_factory`, `prober` и методами `start()`, `stop()`, `library() -> (root, inbox)`, `config(...)`, `engine(config, **kwargs)`, `enqueue_job(job_id) -> Future`, `organize_files(files, *, job_id, source, title, mode="normal") -> dict`, `list_decisions()`, `decision_detail(group_id) -> GroupDTO`, `resolve_decision(group_id, choice) -> Future[ResolveResultDTO]`, `apply_choice(engine, group, choice, root) -> GroupResult`, `inbox_files()`, `reidentify(paths, mode) -> Future`, `accept(paths) -> Future[dict]`, `trash(paths) -> int`, `journals() -> list[JournalDTO]`, `journal_detail(name)`, `undo(name, dry_run) -> Future[dict]`, `clear_choices() -> Future[int]`, `check() -> list[ProblemDTO]`, `predict(request) -> PredictionDTO`, `record_journal(result, *, source, job_id, title, root)`, `update_items(moves, applied)`; функции `planned_moves(groups)`, `predicted_ext(probe, fmt)`. События: `organizer`, `organizer_progress`, `decisions`, `inbox`, `journals`, `job`, `notice`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/organize_fakes.py`

```python
"""Подделки для тестов организации: опознание без сети."""

from __future__ import annotations

import dataclasses
import shutil
import time
from pathlib import Path
from typing import Optional

from musictidy.engine import Engine
from musictidy.models import MBTrack, ReleaseMatch, TagSet
from musictidy.tags import write_file

PF = "Pink Floyd"


def release(rid: str, title: str = "Animals", score: float = 0.95, track_title: str = "Dogs",
            date: str = "1977") -> ReleaseMatch:
    return ReleaseMatch(
        release_id=rid, releasegroup_id=f"g-{rid}", title=title, artist=PF, artist_id="a", date=date,
        country="GB", status="Official", track_count=1, score=score, mapping={0: 0},
        tracks=[MBTrack(position=1, disc=1, title=track_title, length_ms=2000, recording_id="rec",
                        artist=PF, artist_id="a")],
    )


class TitleIdentifier:
    """Кандидаты по названию первого трека группы; delay имитирует работу сети."""

    def __init__(self, by_title: Optional[dict] = None, delay: float = 0.0) -> None:
        self.by_title = by_title or {}
        self.fetched: dict[str, ReleaseMatch] = {}
        self.delay = delay
        self.calls: list[str] = []

    def identify(self, candidate):
        title = candidate.tracks[0].tags.title
        self.calls.append(title)
        if self.delay:
            time.sleep(self.delay)
        return [dataclasses.replace(match) for match in self.by_title.get(title, [])]

    def fetch_release(self, release_id, candidate):
        return self.fetched.get(release_id)


def engine_factory(fake: TitleIdentifier):
    def make(config, **kwargs):
        engine = Engine(config, **kwargs)
        engine.identifier = fake
        engine._text_identifier = lambda: fake
        return engine

    return make


def put_audio(source: Path, folder: Path, name: str, tags: TagSet) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / name
    shutil.copy(source, target)
    write_file(target, tags)
    return target
```

**File:** `backend/tests/test_organizer.py`

```python
"""Сервис организации: задания загрузки, решения, входящие, журнал, прогноз."""

from __future__ import annotations

import json
import os
from pathlib import Path
from types import SimpleNamespace

import pytest
from organize_fakes import PF, TitleIdentifier, engine_factory, put_audio, release

from musictidy.models import TagSet
from mymusic.db import Database
from mymusic.downloads.models import Entry, ProbeResult, TagGuess
from mymusic.downloads.store import JobStore
from mymusic.events import EventBus
from mymusic.keystore import MemorySecretStore
from mymusic.organize.dto import ChoiceRequest, PredictRequest
from mymusic.organize.service import OrganizerService, predicted_ext
from mymusic.settings import Settings, SettingsStore
from mymusic.tools.service import ToolsService

QUIET = {"embed_covers": False, "save_cover_file": False, "artist_image": False,
         "use_lastfm": False, "use_fingerprint": False}


class Prober:
    def __init__(self):
        self.results = {}

    def get(self, probe_id):
        return self.results.get(probe_id)


def make_service(org, fake=None):
    service = OrganizerService(
        settings=org.settings, secrets=MemorySecretStore(), tools=org.tools, paths=org.paths, db=org.db,
        bus=org.bus, jobs=org.jobs, prober=org.prober, engine_factory=engine_factory(fake or org.fake),
    )
    service.start()
    return service


@pytest.fixture()
def org(tmp_path, paths, silence_files):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    library = tmp_path / "Music"
    library.mkdir()
    settings.update({"library": {"root": str(library)}, "organize": QUIET})
    bus = EventBus()
    events = []
    bus.add_listener(events.append)
    env = SimpleNamespace(
        db=db, settings=settings, library=library, inbox=library / "_inbox", bus=bus, events=events,
        jobs=JobStore(db), paths=paths, prober=Prober(), fake=TitleIdentifier(),
        tools=ToolsService(paths, settings, bus, which=lambda name: None, version_of=lambda cmd: None),
        silence=silence_files["mp3"],
    )
    env.inbox.mkdir()
    env.service = make_service(env)
    yield env
    env.service.stop()
    bus.close()
    db.close()


def add_job(org, tracks, folder=""):
    """Задание загрузки с готовыми файлами во входящих. tracks: [(title, artist)]."""
    job_id = f"job{len(org.jobs.jobs()) + 1}"
    items = []
    paths = []
    for index, (title, artist) in enumerate(tracks, 1):
        path = put_audio(org.silence, org.inbox / folder if folder else org.inbox,
                         f"{artist} - {title} [v{job_id}{index}].mp3", TagSet(title=title, artist=artist))
        paths.append(path)
        items.append({"id": f"{job_id}-i{index}", "job_id": job_id, "idx": index,
                      "url": f"https://www.youtube.com/watch?v=v{index}", "tags": json.dumps({"title": title}),
                      "state": "done", "progress": 1.0, "file_path": str(path)})
    org.jobs.insert({"id": job_id, "created_at": f"2026-10-10T00:00:0{len(paths)}", "updated_at": "t",
                     "source_url": "s", "title": tracks[0][0], "subtitle": None, "thumbnail": "thumb",
                     "kind": "single", "mode": "tracks", "options": "{}", "album": None, "folder": folder,
                     "state": "done"}, items)
    return job_id, paths


def target(org, *parts):
    return org.library.joinpath(*parts)


def test_auto_group_moves_to_library(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (path,) = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    job = org.jobs.job(job_id)
    expected = target(org, PF, "Animals (1977)", "01 - Dogs.mp3")
    assert job.organize_state == "done"
    assert job.items[0].final_path == str(expected) and expected.exists() and not path.exists()
    assert job.journal and org.service.runs.get(job.journal).source == "download"
    assert org.service.list_decisions() == []


def test_doubtful_group_becomes_decision(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs"),
                                 release("r3", "Live", score=0.6, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert org.jobs.job(job_id).organize_state == "needs_decision"
    decisions = org.service.list_decisions()
    assert len(decisions) == 1 and decisions[0].job_id == job_id and decisions[0].thumbnail == "thumb"
    detail = org.service.decision_detail(decisions[0].group_id)
    assert [c.release_id for c in detail.alternatives] == ["r2", "r3"]
    assert path.exists()
    assert any(e["type"] == "notice" and e["data"].get("kind") == "needs_decision" for e in org.events)


def test_resolve_with_release(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs"),
                                 release("r3", "Live", score=0.6, track_title="Pigs")]
    job_id, _ = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    result = org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r3")).result(10)
    assert result.group.status == "chosen" and result.journal
    assert target(org, PF, "Live (1977)", "01 - Pigs.mp3").exists()
    assert org.service.decisions.get(group_id).state == "resolved"
    assert org.jobs.job(job_id).organize_state == "done"


def test_resolve_skip_keeps_file_in_inbox(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.resolve_decision(group_id, ChoiceRequest(kind="skip")).result(10)
    renamed = org.inbox / f"{PF} - Pigs.mp3"
    assert renamed.exists() and not path.exists()
    item = org.jobs.job(job_id).items[0]
    assert item.file_path == str(renamed) and item.final_path is None
    assert org.jobs.job(job_id).organize_state == "in_inbox"
    assert org.service.decisions.get(group_id).state == "skipped"


def test_decision_survives_restart(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, _ = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.stop()
    org.service = make_service(org)
    org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r2")).result(10)
    assert target(org, PF, "Animals (1977)", "01 - Pigs.mp3").exists()


def test_missing_files_make_decision_stale(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.stop()
    path.unlink()
    org.service = make_service(org)
    with pytest.raises(LookupError):
        org.service.decision_detail(group_id)
    assert org.service.decisions.get(group_id).state == "stale"


def test_unsorted_is_tidied_and_listed(org):
    job_id, (path,) = add_job(org, [("Nobody Knows", "Band")])
    org.service.enqueue_job(job_id).result(10)
    tidy = org.inbox / "Band - Nobody Knows.mp3"
    assert tidy.exists() and not path.exists()
    job = org.jobs.job(job_id)
    assert job.organize_state == "in_inbox"
    assert job.items[0].file_path == str(tidy)
    listed = org.service.inbox_files()
    assert [f.name for f in listed] == ["Band - Nobody Knows.mp3"]
    assert listed[0].job_id == job_id and listed[0].note == "релиз не найден"
    assert listed[0].source_url == "https://www.youtube.com/watch?v=v1"


def test_accept_moves_by_own_tags(org):
    path = put_audio(org.silence, org.inbox, "x.mp3", TagSet(title="Song", artist="Band"))
    result = org.service.accept([str(path)]).result(10)
    assert result["moved"] == 1 and result["journal"]
    assert target(org, "Band", "Singles", "Band - Song.mp3").exists()
    assert org.service.runs.get(result["journal"]).source == "inbox"


def test_accept_reports_missing_tags(org):
    path = put_audio(org.silence, org.inbox, "x.mp3", TagSet(title="Song"))
    result = org.service.accept([str(path)]).result(10)
    assert result["moved"] == 0 and result["errors"]
    assert path.exists()


def test_trash_only_inside_inbox(org, monkeypatch, tmp_path):
    import send2trash

    trashed = []
    monkeypatch.setattr(send2trash, "send2trash", trashed.append)
    path = put_audio(org.silence, org.inbox, "x.mp3", TagSet(title="Song"))
    assert org.service.trash([str(path)]) == 1
    assert trashed == [str(path)]
    outside = put_audio(org.silence, tmp_path / "elsewhere", "y.mp3", TagSet(title="Song"))
    with pytest.raises(ValueError):
        org.service.trash([str(outside)])
    assert trashed == [str(path)]


def test_reidentify_inbox_file(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    path = put_audio(org.silence, org.inbox, "d.mp3", TagSet(title="Dogs", artist=PF))
    outcome = org.service.reidentify([str(path)], "normal").result(10)
    assert outcome["counts"]["applied"] == 1
    assert target(org, PF, "Animals (1977)", "01 - Dogs.mp3").exists()


def test_journal_list_detail_and_undo(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (path,) = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    journals = org.service.journals()
    assert len(journals) == 1 and journals[0].job_id == job_id
    detail = org.service.journal_detail(journals[0].name)
    assert "move" in [entry.op for entry in detail.entries]
    preview = org.service.undo(journals[0].name, dry_run=True).result(10)
    assert preview["moves"] == 1 and target(org, PF, "Animals (1977)", "01 - Dogs.mp3").exists()
    org.service.undo(journals[0].name, dry_run=False).result(10)
    assert path.exists()
    job = org.jobs.job(job_id)
    assert job.items[0].final_path is None and job.items[0].file_path == str(path)
    assert job.organize_state == "in_inbox"
    assert org.service.journals()[0].undone_at is not None
    with pytest.raises(LookupError):
        org.service.journal_detail("../app.db")


def test_empty_journal_is_not_listed(org):
    path = put_audio(org.silence, org.inbox, "Band - Song.mp3", TagSet(title="Song", artist="Band"))
    outcome = org.service.reidentify([str(path)], "normal").result(10)
    assert outcome["journal"] is None
    assert org.service.journals() == []
    assert not list((org.paths.musictidy / "journal").glob("*.jsonl"))
    assert path.exists()


def test_recovery_on_start(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    org.service.stop()
    job_id, _ = add_job(org, [("Dogs", PF)])
    org.jobs.update_job(job_id, organize_state="pending")
    org.service = make_service(org)
    org.service.queue.submit(100, "wait", lambda: None).result(10)
    assert org.jobs.job(job_id).organize_state == "done"


def test_predict(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    entry = Entry(id="v1", url="u", extractor="Youtube", title="Dogs", duration=2.0,
                  tags=TagGuess(title="Dogs", artist=PF))
    org.prober.results["p1"] = ProbeResult(probe_id="p1", kind="single", source_url="u", extractor="Youtube",
                                           title="Dogs", entries=[entry])
    prediction = org.service.predict(PredictRequest(probe_id="p1", format="mp3"))
    assert prediction.status == "auto" and prediction.match.release_id == "r1"
    assert prediction.tracks[0].entry_id == "v1"
    assert prediction.tracks[0].target_relative == os.path.join(PF, "Animals (1977)", "01 - Dogs.mp3")
    assert not target(org, PF).exists()
    with pytest.raises(LookupError):
        org.service.predict(PredictRequest(probe_id="missing"))


def test_predicted_ext():
    probe = ProbeResult(probe_id="p", kind="single", source_url="u", extractor="Youtube", title="t",
                        formats=[{"format_id": "251", "acodec": "opus", "abr": 130}])
    assert predicted_ext(probe, "original") == "opus"
    assert predicted_ext(probe, "mp3") == "mp3"
    m4a = ProbeResult(probe_id="p", kind="single", source_url="u", extractor="Youtube", title="t",
                      formats=[{"format_id": "140", "acodec": "mp4a.40.2", "ext": "m4a"}])
    assert predicted_ext(m4a, "original") == "m4a"


def test_clear_choices_and_check(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, _ = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r2")).result(10)
    assert org.service.clear_choices().result(10) >= 1
    assert org.service.check() == []
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_organizer.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.organize.service'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/organize/runs.py`

```python
"""Ручной разбор папки. Полная версия в задаче 3 плана 2c."""

from __future__ import annotations

from typing import Any


class ManualRuns:
    def __init__(self, service: Any) -> None:
        self.service = service

    def dispose_all(self) -> None:
        return None
```

**File:** `backend/mymusic/organize/service.py`

```python
"""Организация библиотеки поверх musictidy.engine.

Один рабочий поток с приоритетной очередью: решения пользователя и задачи
от загрузок идут первыми, ручной разбор папки идёт шагами по одной группе
и уступает им место. Сетевые клиенты и запомненный выбор общие на процесс.
"""

from __future__ import annotations

import logging
import os
import re
import threading
from concurrent.futures import Future
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Iterable, Optional

from musictidy.choices import ChoiceStore, choice_key
from musictidy.config import Config
from musictidy.engine import Clients, Engine, GroupResult, describe, journals, undo_run
from musictidy.grouping import group_tracks
from musictidy.journal import read_entries
from musictidy.models import Track
from musictidy.scan import iter_audio_files, read_tracks

from ..downloads.manager import planned_tags
from ..downloads.tagging import to_tagset
from .config import build_config
from .dto import (
    ChoiceRequest,
    DecisionSummary,
    GroupDTO,
    InboxFileDTO,
    JournalDetailDTO,
    JournalDTO,
    JournalEntryDTO,
    PredictedTrackDTO,
    PredictionDTO,
    PredictRequest,
    ProblemDTO,
    ResolveResultDTO,
    candidate_dto,
    group_dto,
    relative,
)
from .queue import PRIORITY_DOWNLOAD, PRIORITY_USER, TaskQueue
from .store import DecisionRecord, DecisionStore, RunStore

log = logging.getLogger("mymusic.organize")

READY = ("auto", "chosen", "accepted")
LEFTOVER = ("unsorted", "skipped", "error")
JOURNAL_NAME = re.compile(r"^run-[\w-]+\.jsonl$")
WAIT = 180.0
ENTRY_LIMIT = 1000
EXTENSIONS = {"mp3": "mp3", "m4a": "m4a", "opus": "opus", "flac": "flac"}

Move = tuple[str, Path, GroupResult]


def _norm(path: Any) -> str:
    return os.path.normcase(os.path.abspath(str(path)))


def _within(path: Path, root: Path) -> bool:
    child = _norm(path)
    parent = _norm(root).rstrip("\\/")
    return child == parent or child.startswith(parent + os.sep)


def planned_moves(groups: Iterable[GroupResult]) -> list[Move]:
    """Пути до и после для каждого файла. Снимать до apply: он подменяет пути треков."""
    moves: list[Move] = []
    for group in groups:
        if group.plan is None:
            continue
        for track_plan in group.plan.track_plans:
            moves.append((str(track_plan.track.path), track_plan.target_path, group))
    return moves


def predicted_ext(probe: Any, fmt: str) -> str:
    if fmt in EXTENSIONS:
        return EXTENSIONS[fmt]
    for item in probe.formats or []:
        codec = (item.acodec or "").lower()
        if codec.startswith("mp4a") or item.ext == "m4a":
            return "m4a"
        if "opus" in codec:
            return "opus"
        if codec == "mp3":
            return "mp3"
        if "vorbis" in codec:
            return "ogg"
        if "flac" in codec:
            return "flac"
    return "opus"


class OrganizerService:
    def __init__(
        self,
        *,
        settings: Any,
        secrets: Any,
        tools: Any,
        paths: Any,
        db: Any,
        bus: Any,
        jobs: Any,
        prober: Any = None,
        engine_factory: Optional[Callable[..., Engine]] = None,
    ) -> None:
        from .runs import ManualRuns

        self.settings = settings
        self.secrets = secrets
        self.tools = tools
        self.paths = paths
        self.bus = bus
        self.jobs = jobs
        self.prober = prober
        self.engine_factory = engine_factory or Engine
        self.decisions = DecisionStore(db)
        self.runs = RunStore(db)
        self.queue = TaskQueue(on_busy=self._on_busy)
        self.manual = ManualRuns(self)
        self._clients: Optional[Clients] = None
        self._clients_key: Optional[tuple] = None
        self._clients_lock = threading.Lock()
        self._choices = ChoiceStore(paths.musictidy / "choices.json")
        self._cache: dict[str, GroupResult] = {}

    # --- Жизненный цикл ----------------------------------------------------

    def start(self) -> None:
        self.queue.start()
        # Задания, которые не успели организоваться до закрытия приложения.
        for job_id in self.jobs.job_ids_with_organize_state(("pending", "running")):
            self.enqueue_job(job_id)

    def stop(self) -> None:
        self.queue.stop()
        self.manual.dispose_all()
        self._choices.save()
        with self._clients_lock:
            if self._clients is not None:
                self._clients.close()
                self._clients = None

    # --- Общие помощники ---------------------------------------------------

    def library(self) -> tuple[Path, Path]:
        library = self.settings.get().library
        root, inbox = library.root_path(), library.inbox_path()
        if root is None or inbox is None:
            raise RuntimeError("сначала выберите папку библиотеки в настройках")
        inbox.mkdir(parents=True, exist_ok=True)
        return root, inbox

    def config(self, *, for_downloads: bool, mode: str = "normal", covers: bool = True,
               lastfm: Optional[bool] = None, fingerprint: Optional[bool] = None) -> Config:
        return build_config(
            self.settings.get(), self.paths, self.secrets, fpcalc=self.tools.fpcalc_path(),
            for_downloads=for_downloads, mode=mode, covers=covers, lastfm=lastfm, fingerprint=fingerprint,
        )

    def engine(self, config: Config, **kwargs: Any) -> Engine:
        return self.engine_factory(config, clients=self._clients_for(config), choices=self._choices, **kwargs)

    def _clients_for(self, config: Config) -> Clients:
        key = (config.user_agent, config.credentials.lastfm_api_key)
        with self._clients_lock:
            if self._clients is None or self._clients_key != key:
                old = self._clients
                self._clients = Clients(config, dead_host_ttl=600)
                self._clients_key = key
                if old is not None:
                    old.close()
            return self._clients

    def _on_busy(self, label: Optional[str]) -> None:
        self.bus.publish("organizer", {"busy": label is not None, "task": label, "queued": self.queue.pending()})

    def _sink(self, key: str, title: str) -> Callable[[Any], None]:
        def on_event(event: Any) -> None:
            if event.kind in ("stage", "progress", "group"):
                self.bus.publish_throttled(key, "organizer_progress", {
                    "task": title, "stage": event.stage, "current": event.current,
                    "total": event.total, "message": event.message,
                })
            elif event.kind == "warning":
                self.bus.publish("notice", {"level": "warning", "message": event.message})

        return on_event

    def record_journal(self, result: Any, *, source: str, job_id: Optional[str], title: Optional[str],
                       root: Path) -> Optional[str]:
        """Запоминает прогон. Журнал без операций удаляется: в списке он бесполезен."""
        path = result.journal
        if path is None:
            return None
        operations = [entry for entry in read_entries(path) if entry.get("op") not in ("run_start", "run_end")]
        if not result.applied_groups or not operations:
            path.unlink(missing_ok=True)
            return None
        stats = result.stats
        counts = {
            "groups": len(result.applied_groups), "files_moved": stats.files_moved,
            "files_tagged": stats.files_tagged, "covers_embedded": stats.covers_embedded,
            "covers_written": stats.covers_written, "missing": len(result.missing),
        }
        self.runs.add(path.name, source, job_id, title, str(root), counts)
        self.bus.publish("journals", {})
        return path.name

    def update_items(self, moves: list[Move], applied: set[str]) -> None:
        """Новые пути файлов в истории загрузок."""
        index = self.jobs.items_by_paths(old for old, _, _ in moves)
        for old, new, group in moves:
            if group.group_id not in applied:
                continue
            item = index.get(_norm(old))
            if item is None:
                continue
            if group.status in READY:
                self.jobs.update_item(item.id, final_path=str(new), organize_note="в библиотеке")
            else:
                self.jobs.update_item(item.id, file_path=str(new), organize_note=group.reason or "не опознано")

    def _note(self, group: GroupResult, note: str) -> None:
        for item in self.jobs.items_by_paths(str(track.path) for track in group.candidate.tracks).values():
            self.jobs.update_item(item.id, organize_note=note)

    def _set_job(self, job_id: str, state: str, summary: Optional[dict] = None, journal: Optional[str] = None):
        fields: dict[str, Any] = {"organize_state": state}
        if summary is not None:
            fields["organize_summary"] = summary
        if journal is not None:
            fields["journal"] = journal
        self.jobs.update_job(job_id, **fields)
        job = self.jobs.job(job_id)
        if job is not None:
            self.bus.publish("job", job.model_dump(mode="json"))
        return job

    # --- Организация файлов ------------------------------------------------

    def organize_files(self, files: list[Path], *, job_id: Optional[str], source: str, title: str,
                       mode: str = "normal") -> dict[str, Any]:
        root, inbox = self.library()
        config = self.config(for_downloads=job_id is not None, mode=mode)
        with self.engine(config, on_event=self._sink(f"organize:{job_id or source}", title)) as engine:
            groups = list(engine.analyze(engine.scan(files=files), root))
            ready = [group for group in groups if group.status in READY]
            pending = [group for group in groups if group.status == "ask"]
            leftover = [engine.tidy_names(group, root) for group in groups if group.status in LEFTOVER]
            moves = planned_moves(ready + leftover)
            result = engine.apply(ready + leftover, root, protect=[inbox])
        applied = set(result.applied_groups)
        journal = self.record_journal(result, source=source, job_id=job_id, title=title, root=root)
        self.update_items(moves, applied)
        for group in pending:
            self.decisions.add(group.group_id, job_id, [str(track.path) for track in group.candidate.tracks],
                               describe(group.candidate))
            self._cache[group.group_id] = group
            self._note(group, "требует решения")
        if pending:
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})
        self.bus.publish("inbox", {})
        counts = {
            "groups": len(groups), "applied": sum(1 for group in ready if group.group_id in applied),
            "pending": len(pending), "unsorted": len(leftover), "missing": len(result.missing),
            "files_moved": result.stats.files_moved,
        }
        return {"journal": journal, "counts": counts, "pending": [group.group_id for group in pending]}

    def enqueue_job(self, job_id: str) -> Future:
        return self.queue.submit(PRIORITY_DOWNLOAD, f"Организация загрузки {job_id}",
                                 lambda: self._organize_job(job_id))

    def _organize_job(self, job_id: str):
        job = self.jobs.job(job_id)
        if job is None:
            return None
        files = [Path(item.file_path) for item in job.items
                 if item.state == "done" and item.file_path and not item.final_path
                 and Path(item.file_path).is_file()]
        if not files:
            return self._set_job(job_id, "done")
        self._set_job(job_id, "running")
        try:
            outcome = self.organize_files(files, job_id=job_id, source="download", title=job.title)
        except Exception as exc:  # noqa: BLE001
            log.exception("организация задания %s", job_id)
            self.bus.publish("notice", {"level": "error",
                                        "message": f"Организация «{job.title}» не удалась: {exc}"})
            return self._set_job(job_id, "failed", {"error": str(exc)})
        counts = outcome["counts"]
        state = "needs_decision" if counts["pending"] else ("in_inbox" if counts["unsorted"] else "done")
        job = self._set_job(job_id, state, counts, outcome["journal"])
        if state == "needs_decision":
            self.bus.publish("notice", {"level": "info", "kind": "needs_decision", "job_id": job_id,
                                        "message": f"«{job.title}»: нужно выбрать релиз"})
        return job

    # --- Решения -----------------------------------------------------------

    def list_decisions(self) -> list[DecisionSummary]:
        result = []
        for record in self.decisions.pending():
            job = self.jobs.job(record.job_id) if record.job_id else None
            result.append(DecisionSummary(
                group_id=record.group_id, job_id=record.job_id, title=record.title or "Группа",
                files=record.files, created_at=record.created_at, thumbnail=job.thumbnail if job else None,
            ))
        return result

    def decision_detail(self, group_id: str) -> GroupDTO:
        future = self.queue.submit(PRIORITY_USER, "Детали решения", lambda: self._decision_dto(group_id))
        return future.result(timeout=WAIT)

    def _decision_dto(self, group_id: str) -> GroupDTO:
        record = self._pending_record(group_id)
        group = self._decision_group(record)
        root, _ = self.library()
        return group_dto(group, root, record.job_id)

    def _pending_record(self, group_id: str) -> DecisionRecord:
        record = self.decisions.get(group_id)
        if record is None or record.state != "pending":
            raise LookupError("решение уже принято или группа не найдена")
        return record

    def _decision_group(self, record: DecisionRecord) -> GroupResult:
        cached = self._cache.get(record.group_id)
        if cached is not None and all(track.path.is_file() for track in cached.candidate.tracks):
            return cached
        files = [Path(path) for path in record.files if Path(path).is_file()]
        if not files:
            self.decisions.set_state(record.group_id, "stale")
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})
            raise LookupError("файлов этой группы больше нет во входящих")
        root, _ = self.library()
        with self.engine(self.config(for_downloads=record.job_id is not None)) as engine:
            groups = list(engine.analyze(engine.scan(files=files), root))
        group = next((item for item in groups if item.group_id == record.group_id), groups[0] if groups else None)
        if group is None:
            raise LookupError("не удалось разобрать группу заново")
        self._cache[record.group_id] = group
        return group

    def resolve_decision(self, group_id: str, choice: ChoiceRequest) -> Future:
        return self.queue.submit(PRIORITY_USER, "Решение по группе",
                                 lambda: self._resolve_decision(group_id, choice))

    def _resolve_decision(self, group_id: str, choice: ChoiceRequest) -> ResolveResultDTO:
        record = self._pending_record(group_id)
        group = self._decision_group(record)
        root, inbox = self.library()
        with self.engine(self.config(for_downloads=record.job_id is not None)) as engine:
            resolved = self.apply_choice(engine, group, choice, root)
            moves = planned_moves([resolved])
            result = engine.apply([resolved], root, protect=[inbox])
        applied = set(result.applied_groups)
        journal = self.record_journal(result, source="decision", job_id=record.job_id, title=record.title, root=root)
        self.update_items(moves, applied)
        self.decisions.set_state(group_id, "skipped" if choice.kind == "skip" else "resolved")
        self._cache.pop(group_id, None)
        if record.job_id:
            self._refresh_job(record.job_id)
        self.bus.publish("decisions", {"count": len(self.decisions.pending())})
        self.bus.publish("inbox", {})
        return ResolveResultDTO(group=group_dto(resolved, root, record.job_id, applied=True), journal=journal)

    def apply_choice(self, engine: Engine, group: GroupResult, choice: ChoiceRequest, root: Path) -> GroupResult:
        if choice.kind == "skip":
            return engine.tidy_names(engine.resolve(group, root, None), root)
        if choice.kind == "accept":
            return engine.accept_as_is(group, root)
        if choice.kind == "release":
            match = next((item for item in group.alternatives if item.release_id == choice.value), None)
            return engine.resolve(group, root, match if match is not None else (choice.value or ""))
        if choice.kind == "musicbrainz":
            return engine.resolve(group, root, choice.value or "")
        raise ValueError("неизвестный вариант решения")

    def _refresh_job(self, job_id: str) -> None:
        if self.decisions.pending_for_job(job_id):
            return
        job = self.jobs.job(job_id)
        if job is None:
            return
        waiting = any(item.state == "done" and item.file_path and not item.final_path
                      and Path(item.file_path).is_file() for item in job.items)
        self._set_job(job_id, "in_inbox" if waiting else "done")

    # --- Входящие ----------------------------------------------------------

    def inbox_files(self) -> list[InboxFileDTO]:
        _, inbox = self.library()
        config = self.config(for_downloads=False)
        paths = list(iter_audio_files(inbox, config))
        tracks, broken = read_tracks(paths, config)
        items = self.jobs.items_by_paths(str(path) for path in paths)
        pending = {_norm(path): record.group_id for record in self.decisions.pending() for path in record.files}
        result = []
        for track in tracks + broken:
            key = _norm(track.path)
            item = items.get(key)
            try:
                modified = datetime.fromtimestamp(track.path.stat().st_mtime).isoformat(timespec="seconds")
            except OSError:
                modified = ""
            result.append(InboxFileDTO(
                path=str(track.path), relative=relative(track.path, inbox), name=track.path.name,
                title=track.tags.title, artist=track.tags.artist or track.tags.albumartist, album=track.tags.album,
                duration=round(track.duration or 0.0, 1), size=track.filesize, has_art=track.has_art,
                modified=modified, job_id=item.job_id if item else None, source_url=item.url if item else None,
                note=(item.organize_note if item else None) or track.error, pending_decision=pending.get(key),
            ))
        result.sort(key=lambda entry: entry.modified, reverse=True)
        return result

    def _inbox_paths(self, paths: Iterable[str]) -> list[Path]:
        _, inbox = self.library()
        checked = []
        for raw in paths:
            path = Path(os.path.abspath(raw))
            if not _within(path, inbox) or _within(path, inbox / ".tmp"):
                raise ValueError(f"файл не во входящих: {raw}")
            if not path.is_file():
                raise LookupError(f"файл не найден: {raw}")
            checked.append(path)
        if not checked:
            raise ValueError("не выбрано ни одного файла")
        return checked

    def reidentify(self, paths: Iterable[str], mode: str = "normal") -> Future:
        files = self._inbox_paths(paths)
        return self.queue.submit(PRIORITY_USER, "Опознаю входящие", lambda: self.organize_files(
            files, job_id=None, source="inbox", title="Входящие", mode=mode))

    def accept(self, paths: Iterable[str]) -> Future:
        files = self._inbox_paths(paths)
        return self.queue.submit(PRIORITY_USER, "Принимаю как есть", lambda: self._accept(files))

    def _accept(self, files: list[Path]) -> dict[str, Any]:
        root, inbox = self.library()
        config = self.config(for_downloads=False)
        accepted: list[GroupResult] = []
        errors: list[str] = []
        with self.engine(config) as engine:
            scan = engine.scan(files=files)
            for candidate in group_tracks(scan.tracks, config):
                try:
                    accepted.append(engine.accept_as_is(GroupResult(choice_key(candidate), candidate, "unsorted"), root))
                except ValueError as exc:
                    errors.append(str(exc))
            moves = planned_moves(accepted)
            result = engine.apply(accepted, root, protect=[inbox])
        applied = set(result.applied_groups)
        journal = self.record_journal(result, source="inbox", job_id=None, title="Принято как есть", root=root)
        self.update_items(moves, applied)
        self.bus.publish("inbox", {})
        return {"journal": journal, "moved": result.stats.files_moved, "errors": errors}

    def trash(self, paths: Iterable[str]) -> int:
        from send2trash import send2trash

        files = self._inbox_paths(paths)
        for path in files:
            send2trash(str(path))
        self.bus.publish("inbox", {})
        return len(files)

    # --- Журнал ------------------------------------------------------------

    def journals(self) -> list[JournalDTO]:
        existing = {path.name for path in journals(self.config(for_downloads=False))}
        return [
            JournalDTO(name=record.journal, created_at=record.created_at, source=record.source,
                       title=record.title, job_id=record.job_id, root=record.root, counts=record.counts,
                       undone_at=record.undone_at)
            for record in self.runs.all() if record.journal in existing
        ]

    def _journal_path(self, name: str) -> Path:
        if not JOURNAL_NAME.match(name):
            raise LookupError("журнал не найден")
        path = self.paths.musictidy / "journal" / name
        if not path.is_file():
            raise LookupError("журнал не найден")
        return path

    def journal_detail(self, name: str) -> JournalDetailDTO:
        path = self._journal_path(name)
        record = self.runs.get(name)
        entries = [entry for entry in read_entries(path) if entry.get("op") not in ("run_start", "run_end")]
        journal = JournalDTO(
            name=name, created_at=record.created_at if record else "", source=record.source if record else "unknown",
            title=record.title if record else None, job_id=record.job_id if record else None,
            root=record.root if record else None, counts=record.counts if record else {},
            undone_at=record.undone_at if record else None,
        )
        return JournalDetailDTO(
            journal=journal,
            entries=[JournalEntryDTO(op=str(entry.get("op")), src=entry.get("src"), dst=entry.get("dst"),
                                     path=entry.get("path")) for entry in entries[:ENTRY_LIMIT]],
            truncated=len(entries) > ENTRY_LIMIT,
        )

    def undo(self, name: str, dry_run: bool) -> Future:
        path = self._journal_path(name)
        return self.queue.submit(PRIORITY_USER, "Откат прогона", lambda: self._undo(path, dry_run))

    def _undo(self, path: Path, dry_run: bool) -> dict[str, int]:
        counters = undo_run(self.config(for_downloads=False), path, dry_run=dry_run)
        if dry_run:
            return counters
        record = self.runs.get(path.name)
        self.runs.mark_undone(path.name)
        if record is not None and record.job_id:
            self._after_undo(path, record.job_id)
        self.bus.publish("journals", {})
        self.bus.publish("inbox", {})
        return counters

    def _after_undo(self, path: Path, job_id: str) -> None:
        back = {_norm(entry["dst"]): entry["src"] for entry in read_entries(path)
                if entry.get("op") == "move" and entry.get("dst") and entry.get("src")}
        job = self.jobs.job(job_id)
        if job is None:
            return
        for item in job.items:
            fields: dict[str, Any] = {}
            if item.final_path and _norm(item.final_path) in back:
                fields.update(final_path=None, file_path=back[_norm(item.final_path)])
            elif item.file_path and _norm(item.file_path) in back:
                fields["file_path"] = back[_norm(item.file_path)]
            if fields:
                fields["organize_note"] = "возвращено откатом"
                self.jobs.update_item(item.id, **fields)
        self._set_job(job_id, "in_inbox")

    # --- Прочее ------------------------------------------------------------

    def clear_choices(self) -> Future:
        return self.queue.submit(PRIORITY_USER, "Сброс запомненного выбора", self._clear_choices)

    def _clear_choices(self) -> int:
        removed = self._choices.clear()
        self._choices.save()
        return removed

    def check(self) -> list[ProblemDTO]:
        engine = self.engine(self.config(for_downloads=False))
        try:
            return [ProblemDTO(code=p.code, message=p.message, fatal=p.fatal) for p in engine.check()]
        finally:
            engine.close()

    def predict(self, request: PredictRequest) -> PredictionDTO:
        probe = self.prober.get(request.probe_id) if self.prober is not None else None
        if probe is None:
            raise LookupError("превью устарело, откройте ссылку заново")
        root, _ = self.library()
        wanted = set(request.entry_ids) if request.entry_ids else None
        chosen = [entry for entry in probe.entries if entry.available and (wanted is None or entry.id in wanted)]
        if not chosen:
            raise ValueError("не выбрано ни одного трека")
        _, tag_list = planned_tags(probe, chosen, request.mode, request.overrides, request.album_override)
        ext = predicted_ext(probe, request.format)
        tracks = [
            Track(path=root / "_predict" / f"{index:04d}.{ext}", duration=float(entry.duration or 0),
                  tags=to_tagset(tags, None))
            for index, (entry, tags) in enumerate(zip(chosen, tag_list))
        ]
        by_path = {_norm(track.path): entry.id for track, entry in zip(tracks, chosen)}
        with self.engine(self.config(for_downloads=True, fingerprint=False)) as engine:
            prediction = engine.predict(tracks, root)
        predicted = []
        if prediction.plan is not None:
            for track_plan in prediction.plan.track_plans:
                tags = track_plan.new_tags
                predicted.append(PredictedTrackDTO(
                    entry_id=by_path.get(_norm(track_plan.track.path), ""),
                    target_relative=relative(track_plan.target_path, root),
                    title=tags.title, artist=tags.artist, album=tags.album, albumartist=tags.albumartist,
                    year=tags.year, tracknumber=tags.tracknumber,
                ))
        return PredictionDTO(
            status=prediction.status,
            match=candidate_dto(prediction.match) if prediction.match else None,
            alternatives=[candidate_dto(match) for match in prediction.alternatives[:3]],
            cover_url=prediction.plan.cover_url if prediction.plan else None,
            tracks=predicted,
        )
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/organize backend/tests
git commit -m "Add organizer service: download organizing, decisions, inbox, journal, prediction"
```

---

### Task 3: Ручной разбор папки

**Files:**
- Modify: `backend/mymusic/organize/runs.py` (полная версия)
- Test: `backend/tests/test_manual_runs.py`

**Interfaces:**
- Consumes: `OrganizerService` (`queue`, `library()`, `config()`, `engine()`, `apply_choice()`, `record_journal()`, `update_items()`, `bus`), `planned_moves`, DTO.
- Produces: `ManualRuns(service)`: `start(request: RunRequest) -> RunDTO`, `get(run_id) -> RunDTO`, `resolve(run_id, request: RunResolveRequest) -> GroupDTO`, `apply(run_id, group_ids) -> ApplyDTO`, `cancel(run_id) -> RunDTO`, `dispose(run_id)`, `dispose_all()`; `MAX_RUNS = 3`. События: `run` (RunDTO без групп), `run_group` (`{"run_id", "group"}`), `run_progress`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_manual_runs.py`

```python
"""Ручной разбор папки шагами по группе."""

from __future__ import annotations

import threading
from types import SimpleNamespace

import pytest
from fakes import wait_until
from organize_fakes import PF, TitleIdentifier, engine_factory, put_audio, release

from musictidy.models import TagSet
from mymusic.db import Database
from mymusic.downloads.store import JobStore
from mymusic.events import EventBus
from mymusic.keystore import MemorySecretStore
from mymusic.organize.dto import RunRequest, RunResolveRequest
from mymusic.organize.queue import PRIORITY_USER
from mymusic.organize.service import OrganizerService
from mymusic.settings import Settings, SettingsStore
from mymusic.tools.service import ToolsService

QUIET = {"embed_covers": False, "save_cover_file": False, "artist_image": False,
         "use_lastfm": False, "use_fingerprint": False}


@pytest.fixture()
def env(tmp_path, paths, silence_files):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    library = tmp_path / "Music"
    library.mkdir()
    settings.update({"library": {"root": str(library)}, "organize": QUIET})
    bus = EventBus()
    events = []
    bus.add_listener(events.append)
    fake = TitleIdentifier({"Dogs": [release("r1")],
                            "Pigs": [release("r2", score=0.7, track_title="Pigs"),
                                     release("r3", "Live", score=0.6, track_title="Pigs")]})
    service = OrganizerService(
        settings=settings, secrets=MemorySecretStore(),
        tools=ToolsService(paths, settings, bus, which=lambda name: None, version_of=lambda cmd: None),
        paths=paths, db=db, bus=bus, jobs=JobStore(db), engine_factory=engine_factory(fake),
    )
    service.start()
    old = library / "Old"
    put_audio(silence_files["mp3"], old / "a", "dogs.mp3", TagSet(title="Dogs", artist=PF, album="A1"))
    put_audio(silence_files["mp3"], old / "b", "pigs.mp3", TagSet(title="Pigs", artist=PF, album="A2"))
    yield SimpleNamespace(service=service, runs=service.manual, library=library, old=old, fake=fake,
                          events=events, silence=silence_files["mp3"])
    service.stop()
    bus.close()
    db.close()


def ready(env, run_id):
    return wait_until(lambda: env.runs.get(run_id).state in ("ready", "failed", "canceled"), timeout=10)


def by_status(run):
    return {group.status: group for group in run.groups}


def test_analyze_then_apply_selected(env):
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert run.state == "analyzing"
    assert ready(env, run.id)
    run = env.runs.get(run.id)
    assert run.state == "ready"
    assert sorted(by_status(run)) == ["ask", "auto"]
    assert run.summary == {"auto": 1, "ask": 1}
    auto = by_status(run)["auto"]
    result = env.runs.apply(run.id, [auto.group_id])
    assert result.applied == [auto.group_id] and result.journal
    assert (env.library / PF / "Animals (1977)" / "01 - Dogs.mp3").exists()
    assert not (env.old / "a").exists()
    after = env.runs.get(run.id)
    assert by_status(after)["auto"].applied is True
    assert after.journals == [result.journal]
    assert any(e["type"] == "run_group" for e in env.events)


def test_resolve_then_apply(env):
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert ready(env, run.id)
    ask = by_status(env.runs.get(run.id))["ask"]
    chosen = env.runs.resolve(run.id, RunResolveRequest(group_id=ask.group_id, kind="release", value="r3"))
    assert chosen.status == "chosen" and chosen.applicable
    env.runs.apply(run.id, [ask.group_id])
    assert (env.library / PF / "Live (1977)" / "01 - Pigs.mp3").exists()


def test_cancel(env):
    env.fake.delay = 0.3
    for index in range(5):
        put_audio(env.silence, env.old / f"x{index}", "song.mp3", TagSet(title=f"Song {index}", artist="X", album=f"L{index}"))
    run = env.runs.start(RunRequest(root=str(env.old)))
    env.runs.cancel(run.id)
    assert ready(env, run.id)
    assert env.runs.get(run.id).state == "canceled"


def test_user_task_runs_between_steps(env):
    env.fake.delay = 0.2
    for index in range(4):
        put_audio(env.silence, env.old / f"x{index}", "song.mp3", TagSet(title=f"Song {index}", artist="X", album=f"L{index}"))
    order = []
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert wait_until(lambda: env.runs.get(run.id).groups, timeout=10)
    done = threading.Event()
    env.service.queue.submit(PRIORITY_USER, "user", lambda: (order.append("user"), done.set()))
    assert done.wait(5)
    order.append("run-ready" if env.runs.get(run.id).state == "ready" else "run-busy")
    assert order == ["user", "run-busy"]
    assert ready(env, run.id)


def test_missing_folder_and_dispose(env, tmp_path):
    with pytest.raises(ValueError):
        env.runs.start(RunRequest(root=str(tmp_path / "nope")))
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert ready(env, run.id)
    env.runs.dispose(run.id)
    with pytest.raises(LookupError):
        env.runs.get(run.id)


def test_old_runs_are_pruned(env):
    ids = []
    for _ in range(4):
        run = env.runs.start(RunRequest(root=str(env.old)))
        assert ready(env, run.id)
        ids.append(run.id)
    with pytest.raises(LookupError):
        env.runs.get(ids[0])
    assert env.runs.get(ids[-1]).state == "ready"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_manual_runs.py -q`
Expected: FAIL (`AttributeError: 'ManualRuns' object has no attribute 'start'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/organize/runs.py`

```python
"""Ручной разбор папки.

Разбор идёт задачами очереди организации по одной группе: после каждой
группы задача ставит в очередь следующий шаг, и всё более срочное
(решения пользователя, задания загрузки) успевает выполниться между ними.
"""

from __future__ import annotations

import logging
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator, Optional

from musictidy.engine import Cancelled, Engine, GroupResult

from .dto import ApplyDTO, GroupDTO, ProblemDTO, RunDTO, RunRequest, RunResolveRequest, group_dto
from .queue import PRIORITY_ANALYZE, PRIORITY_APPLY, PRIORITY_USER

log = logging.getLogger("mymusic.organize.runs")

MAX_RUNS = 3
WAIT = 3600.0
FINISHED = ("ready", "failed", "canceled")


@dataclass
class ManualRun:
    id: str
    root: Path
    library_root: Path
    inbox: Path
    mode: str
    created_at: str
    engine: Optional[Engine] = None
    generator: Optional[Iterator[GroupResult]] = None
    state: str = "analyzing"
    error: Optional[str] = None
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    problems: list[ProblemDTO] = field(default_factory=list)
    groups: dict[str, GroupResult] = field(default_factory=dict)
    applied: set[str] = field(default_factory=set)
    unreadable: list[str] = field(default_factory=list)
    journals: list[str] = field(default_factory=list)
    cancel: threading.Event = field(default_factory=threading.Event)


class ManualRuns:
    def __init__(self, service: Any) -> None:
        self.service = service
        self._runs: dict[str, ManualRun] = {}
        self._lock = threading.Lock()

    # --- Управление --------------------------------------------------------

    def start(self, request: RunRequest) -> RunDTO:
        root = Path(request.root)
        if not root.is_dir():
            raise ValueError(f"папка не найдена: {root}")
        library_root, inbox = self.service.library()
        run = ManualRun(id=uuid.uuid4().hex, root=root, library_root=library_root, inbox=inbox,
                        mode=request.mode, created_at=datetime.now().isoformat(timespec="seconds"))
        config = self.service.config(for_downloads=False, mode=request.mode, covers=request.covers,
                                     lastfm=request.lastfm, fingerprint=request.fingerprint)
        run.engine = self.service.engine(config, cancel=run.cancel, on_event=self._sink(run))
        with self._lock:
            self._runs[run.id] = run
            # Словарь хранит порядок добавления: первым вытесняется самый старый разбор.
            while len(self._runs) > MAX_RUNS:
                oldest = self._runs.pop(next(iter(self._runs)))
                self._close_later(oldest)
        self.service.queue.submit(PRIORITY_ANALYZE, f"Разбор {root.name}", lambda: self._begin(run))
        self._publish(run)
        return self.dto(run, include_groups=False)

    def get(self, run_id: str) -> RunDTO:
        return self.dto(self._require(run_id))

    def resolve(self, run_id: str, request: RunResolveRequest) -> GroupDTO:
        run = self._require(run_id)
        if request.group_id not in run.groups:
            raise LookupError("группа не найдена")
        future = self.service.queue.submit(PRIORITY_USER, "Решение в разборе", lambda: self._resolve(run, request))
        return future.result(timeout=WAIT)

    def apply(self, run_id: str, group_ids: list[str]) -> ApplyDTO:
        run = self._require(run_id)
        future = self.service.queue.submit(PRIORITY_APPLY, f"Применяю разбор {run.root.name}",
                                           lambda: self._apply(run, group_ids))
        return future.result(timeout=WAIT)

    def cancel(self, run_id: str) -> RunDTO:
        run = self._require(run_id)
        run.cancel.set()
        return self.dto(run, include_groups=False)

    def dispose(self, run_id: str) -> None:
        with self._lock:
            run = self._runs.pop(run_id, None)
        if run is None:
            raise LookupError("разбор не найден")
        self._close_later(run)

    def dispose_all(self) -> None:
        with self._lock:
            runs = list(self._runs.values())
            self._runs.clear()
        for run in runs:
            run.cancel.set()
            if run.engine is not None:
                run.engine.close()

    def _require(self, run_id: str) -> ManualRun:
        with self._lock:
            run = self._runs.get(run_id)
        if run is None:
            raise LookupError("разбор не найден")
        return run

    def _close_later(self, run: ManualRun) -> None:
        run.cancel.set()
        if run.engine is not None:
            engine = run.engine
            self.service.queue.submit(PRIORITY_USER, "Закрываю разбор", engine.close)

    # --- Шаги в очереди ----------------------------------------------------

    def _begin(self, run: ManualRun) -> None:
        if run.cancel.is_set():
            return self._finish(run, "canceled")
        problems = run.engine.check()
        run.problems = [ProblemDTO(code=p.code, message=p.message, fatal=p.fatal) for p in problems]
        fatal = next((p for p in problems if p.fatal), None)
        if fatal is not None:
            return self._finish(run, "failed", fatal.message)
        try:
            scan = run.engine.scan(root=run.root)
        except Cancelled:
            return self._finish(run, "canceled")
        run.unreadable = [str(track.path) for track in scan.unreadable]
        run.generator = run.engine.analyze(scan, run.library_root)
        self._next(run)

    def _next(self, run: ManualRun) -> None:
        self.service.queue.submit(PRIORITY_ANALYZE, f"Разбор {run.root.name}", lambda: self._step(run))

    def _step(self, run: ManualRun) -> None:
        if run.state != "analyzing" or run.generator is None:
            return
        try:
            group = next(run.generator)
        except StopIteration:
            return self._finish(run, "ready")
        except Cancelled:
            return self._finish(run, "canceled")
        except Exception as exc:  # noqa: BLE001
            log.exception("разбор %s", run.root)
            return self._finish(run, "failed", str(exc))
        run.groups[group.group_id] = group
        self.service.bus.publish("run_group", {
            "run_id": run.id, "group": group_dto(group, run.library_root).model_dump(mode="json")})
        self._next(run)

    def _resolve(self, run: ManualRun, request: RunResolveRequest) -> GroupDTO:
        group = run.groups[request.group_id]
        resolved = self.service.apply_choice(run.engine, group, request, run.library_root)
        run.groups[group.group_id] = resolved
        return group_dto(resolved, run.library_root)

    def _apply(self, run: ManualRun, group_ids: list[str]) -> ApplyDTO:
        from .service import planned_moves

        selected = [run.groups[group_id] for group_id in group_ids
                    if group_id in run.groups and group_id not in run.applied and run.groups[group_id].applicable]
        moves = planned_moves(selected)
        result = run.engine.apply(selected, run.library_root, protect=[run.inbox])
        applied = set(result.applied_groups)
        run.applied |= applied
        journal = self.service.record_journal(result, source="manual", job_id=None, title=run.root.name,
                                              root=run.library_root)
        if journal:
            run.journals.append(journal)
        self.service.update_items(moves, applied)
        self.service.bus.publish("inbox", {})
        self._publish(run)
        stats = result.stats
        return ApplyDTO(journal=journal, applied=sorted(applied), missing=result.missing,
                        files_moved=stats.files_moved, files_tagged=stats.files_tagged,
                        covers_embedded=stats.covers_embedded, cancelled=result.cancelled)

    def _finish(self, run: ManualRun, state: str, error: Optional[str] = None) -> None:
        run.state = state
        run.error = error
        run.generator = None
        self._publish(run)

    # --- События и модели --------------------------------------------------

    def _sink(self, run: ManualRun):
        def on_event(event: Any) -> None:
            if event.kind in ("stage", "progress", "group"):
                if event.stage:
                    run.stage = event.stage
                run.current = event.current
                run.total = event.total
                self.service.bus.publish_throttled(f"run:{run.id}", "run_progress", {
                    "run_id": run.id, "stage": run.stage, "current": run.current,
                    "total": run.total, "message": event.message,
                })
            elif event.kind == "warning":
                run.problems.append(ProblemDTO(code="warning", message=event.message))

        return on_event

    def _publish(self, run: ManualRun) -> None:
        self.service.bus.publish("run", self.dto(run, include_groups=False).model_dump(mode="json"),
                                 supersede=f"run:{run.id}")

    def dto(self, run: ManualRun, include_groups: bool = True) -> RunDTO:
        summary: dict[str, int] = {}
        for group in run.groups.values():
            summary[group.status] = summary.get(group.status, 0) + 1
        if run.applied:
            summary["applied"] = len(run.applied)
        groups = [group_dto(group, run.library_root, applied=group.group_id in run.applied)
                  for group in run.groups.values()] if include_groups else []
        return RunDTO(
            id=run.id, root=str(run.root), mode=run.mode, state=run.state, error=run.error,
            created_at=run.created_at, stage=run.stage, current=run.current, total=run.total,
            problems=list(run.problems), summary=summary, groups=groups, unreadable=list(run.unreadable),
            journals=list(run.journals),
        )
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/organize/runs.py backend/tests/test_manual_runs.py
git commit -m "Add step-by-step manual folder runs"
```

---

### Task 4: API организации и сборка контекста

**Files:**
- Create: `backend/mymusic/api/organize_api.py`
- Modify: `backend/mymusic/context.py`, `backend/mymusic/api/__init__.py`
- Test: `backend/tests/test_api_organize.py`

**Interfaces:**
- Consumes: `OrganizerService`, `ManualRuns`, DTO.
- Produces: поле `AppContext.organizer`; `build_context(..., engine_factory=None)`; `downloads.on_job_done = organizer.enqueue_job`; сервисы стартуют в порядке `[organizer, downloads]`. Маршруты: `GET /api/organize/decisions`, `GET /api/organize/decisions/{gid}`, `POST /api/organize/decisions/{gid}/resolve`, `GET /api/organize/inbox`, `POST /api/organize/inbox/{reidentify|accept|trash}`, `POST /api/organize/runs`, `GET|DELETE /api/organize/runs/{id}`, `POST /api/organize/runs/{id}/{resolve|apply|cancel}`, `GET /api/organize/journals`, `GET /api/organize/journals/{name}`, `POST /api/organize/journals/{name}/undo`, `POST /api/organize/choices/clear`, `GET /api/organize/check`, `POST /api/predict`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_api_organize.py`

```python
"""API организации."""

from __future__ import annotations

import json

import pytest
from fakes import wait_until
from organize_fakes import PF, TitleIdentifier, engine_factory, put_audio, release

from musictidy.models import TagSet

QUIET = {"embed_covers": False, "save_cover_file": False, "artist_image": False,
         "use_lastfm": False, "use_fingerprint": False}


@pytest.fixture()
def lib(client, ctx, tmp_path):
    root = tmp_path / "Music"
    root.mkdir()
    assert client.put("/api/settings", json={"library": {"root": str(root)}, "organize": QUIET}).status_code == 200
    fake = TitleIdentifier({"Dogs": [release("r1")],
                            "Pigs": [release("r2", score=0.7, track_title="Pigs")]})
    ctx.organizer.engine_factory = engine_factory(fake)
    return root


def make_job(ctx, path, title):
    ctx.jobs.insert({"id": "job1", "created_at": "t", "updated_at": "t", "source_url": "s", "title": title,
                     "subtitle": None, "thumbnail": None, "kind": "single", "mode": "tracks", "options": "{}",
                     "album": None, "folder": "", "state": "done"},
                    [{"id": "i1", "job_id": "job1", "idx": 1, "url": "u", "tags": json.dumps({"title": title}),
                      "state": "done", "file_path": str(path)}])
    ctx.organizer.enqueue_job("job1").result(10)


def test_decision_flow(client, ctx, lib, silence_files):
    path = put_audio(silence_files["mp3"], lib / "_inbox", "p.mp3", TagSet(title="Pigs", artist=PF))
    make_job(ctx, path, "Pigs")
    decisions = client.get("/api/organize/decisions").json()
    assert len(decisions) == 1
    group_id = decisions[0]["group_id"]
    detail = client.get(f"/api/organize/decisions/{group_id}").json()
    assert detail["alternatives"][0]["release_id"] == "r2"
    resolved = client.post(f"/api/organize/decisions/{group_id}/resolve", json={"kind": "release", "value": "r2"})
    assert resolved.status_code == 200 and resolved.json()["group"]["status"] == "chosen"
    assert client.post(f"/api/organize/decisions/{group_id}/resolve", json={"kind": "skip"}).status_code == 404
    assert client.get("/api/jobs/job1").json()["organize_state"] == "done"


def test_inbox_endpoints(client, ctx, lib, silence_files, monkeypatch):
    import send2trash

    keep = put_audio(silence_files["mp3"], lib / "_inbox", "keep.mp3", TagSet(title="Song", artist="Band"))
    drop = put_audio(silence_files["mp3"], lib / "_inbox", "drop.mp3", TagSet(title="Junk"))
    names = sorted(item["name"] for item in client.get("/api/organize/inbox").json())
    assert names == ["drop.mp3", "keep.mp3"]
    accepted = client.post("/api/organize/inbox/accept", json={"paths": [str(keep)]}).json()
    assert accepted["moved"] == 1
    trashed = []
    monkeypatch.setattr(send2trash, "send2trash", trashed.append)
    assert client.post("/api/organize/inbox/trash", json={"paths": [str(drop)]}).json() == {"trashed": 1}
    outside = client.post("/api/organize/inbox/trash", json={"paths": [str(lib / "x.mp3")]})
    assert outside.status_code == 422
    assert client.post("/api/organize/inbox/reidentify", json={"paths": [str(drop)], "mode": "normal"}).status_code == 202


def test_runs_endpoints(client, ctx, lib, silence_files):
    old = lib / "Old"
    put_audio(silence_files["mp3"], old, "dogs.mp3", TagSet(title="Dogs", artist=PF, album="A1"))
    run = client.post("/api/organize/runs", json={"root": str(old)}).json()
    assert wait_until(lambda: client.get(f"/api/organize/runs/{run['id']}").json()["state"] == "ready", 10)
    groups = client.get(f"/api/organize/runs/{run['id']}").json()["groups"]
    applied = client.post(f"/api/organize/runs/{run['id']}/apply", json={"group_ids": [groups[0]["group_id"]]}).json()
    assert applied["files_moved"] == 1
    assert client.post(f"/api/organize/runs/{run['id']}/cancel").json()["state"] == "ready"
    assert client.delete(f"/api/organize/runs/{run['id']}").status_code == 204
    assert client.get(f"/api/organize/runs/{run['id']}").status_code == 404
    assert client.post("/api/organize/runs", json={"root": str(lib / "missing")}).status_code == 422


def test_journals_and_undo(client, ctx, lib, silence_files):
    path = put_audio(silence_files["mp3"], lib / "_inbox", "d.mp3", TagSet(title="Dogs", artist=PF))
    make_job(ctx, path, "Dogs")
    journals = client.get("/api/organize/journals").json()
    assert len(journals) == 1
    name = journals[0]["name"]
    assert client.get(f"/api/organize/journals/{name}").json()["entries"]
    preview = client.post(f"/api/organize/journals/{name}/undo", json={"dry_run": True}).json()
    assert preview["moves"] == 1
    client.post(f"/api/organize/journals/{name}/undo", json={"dry_run": False})
    assert path.exists()
    assert client.get("/api/organize/journals/nope.jsonl").status_code == 404


def test_misc(client, ctx, lib):
    assert client.post("/api/organize/choices/clear").json() == {"removed": 0}
    assert client.get("/api/organize/check").json() == []
    assert client.post("/api/predict", json={"probe_id": "missing"}).status_code == 404


def test_requires_library(client):
    assert client.get("/api/organize/inbox").status_code == 409
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_api_organize.py -q`
Expected: FAIL (у `AppContext` нет `organizer`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/api/organize_api.py`

```python
"""Организация: решения, входящие, разбор папки, журнал, прогноз."""

from __future__ import annotations

from concurrent.futures import TimeoutError as FutureTimeout
from typing import Any, Callable

from fastapi import APIRouter, Depends, HTTPException, Response

from ..context import AppContext
from ..organize.dto import (
    ApplyDTO,
    ChoiceRequest,
    DecisionSummary,
    GroupDTO,
    InboxFileDTO,
    JournalDetailDTO,
    JournalDTO,
    PathsRequest,
    PredictionDTO,
    PredictRequest,
    ProblemDTO,
    ReidentifyRequest,
    ResolveResultDTO,
    RunApplyRequest,
    RunDTO,
    RunRequest,
    RunResolveRequest,
    UndoRequest,
)
from .deps import get_ctx

router = APIRouter(tags=["organize"])
WAIT = 180.0


def _call(action: Callable[[], Any]) -> Any:
    try:
        return action()
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc
    except (FutureTimeout, TimeoutError) as exc:
        raise HTTPException(504, detail="организация не успела ответить, попробуйте ещё раз") from exc


@router.get("/organize/decisions", response_model=list[DecisionSummary])
def decisions(ctx: AppContext = Depends(get_ctx)):
    return ctx.organizer.list_decisions()


@router.get("/organize/decisions/{group_id}", response_model=GroupDTO)
def decision(group_id: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.decision_detail(group_id))


@router.post("/organize/decisions/{group_id}/resolve", response_model=ResolveResultDTO)
def resolve(group_id: str, choice: ChoiceRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.resolve_decision(group_id, choice).result(timeout=WAIT))


@router.get("/organize/inbox", response_model=list[InboxFileDTO])
def inbox(ctx: AppContext = Depends(get_ctx)):
    return _call(ctx.organizer.inbox_files)


@router.post("/organize/inbox/reidentify", status_code=202)
def reidentify(request: ReidentifyRequest, ctx: AppContext = Depends(get_ctx)) -> dict:
    _call(lambda: ctx.organizer.reidentify(request.paths, request.mode))
    return {"queued": True}


@router.post("/organize/inbox/accept")
def accept(request: PathsRequest, ctx: AppContext = Depends(get_ctx)) -> dict:
    return _call(lambda: ctx.organizer.accept(request.paths).result(timeout=WAIT))


@router.post("/organize/inbox/trash")
def trash(request: PathsRequest, ctx: AppContext = Depends(get_ctx)) -> dict:
    return {"trashed": _call(lambda: ctx.organizer.trash(request.paths))}


@router.post("/organize/runs", response_model=RunDTO)
def start_run(request: RunRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.start(request))


@router.get("/organize/runs/{run_id}", response_model=RunDTO)
def get_run(run_id: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.get(run_id))


@router.post("/organize/runs/{run_id}/resolve", response_model=GroupDTO)
def resolve_in_run(run_id: str, request: RunResolveRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.resolve(run_id, request))


@router.post("/organize/runs/{run_id}/apply", response_model=ApplyDTO)
def apply_run(run_id: str, request: RunApplyRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.apply(run_id, request.group_ids))


@router.post("/organize/runs/{run_id}/cancel", response_model=RunDTO)
def cancel_run(run_id: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.manual.cancel(run_id))


@router.delete("/organize/runs/{run_id}", status_code=204)
def dispose_run(run_id: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    _call(lambda: ctx.organizer.manual.dispose(run_id))
    return Response(status_code=204)


@router.get("/organize/journals", response_model=list[JournalDTO])
def journals(ctx: AppContext = Depends(get_ctx)):
    return _call(ctx.organizer.journals)


@router.get("/organize/journals/{name}", response_model=JournalDetailDTO)
def journal(name: str, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.journal_detail(name))


@router.post("/organize/journals/{name}/undo")
def undo(name: str, request: UndoRequest, ctx: AppContext = Depends(get_ctx)) -> dict:
    return _call(lambda: ctx.organizer.undo(name, request.dry_run).result(timeout=WAIT))


@router.post("/organize/choices/clear")
def clear_choices(ctx: AppContext = Depends(get_ctx)) -> dict:
    return {"removed": _call(lambda: ctx.organizer.clear_choices().result(timeout=WAIT))}


@router.get("/organize/check", response_model=list[ProblemDTO])
def check(ctx: AppContext = Depends(get_ctx)):
    return _call(ctx.organizer.check)


@router.post("/predict", response_model=PredictionDTO)
def predict(request: PredictRequest, ctx: AppContext = Depends(get_ctx)):
    return _call(lambda: ctx.organizer.predict(request))
```

**File:** `backend/mymusic/api/__init__.py`

```python
"""Маршруты HTTP API."""

from __future__ import annotations

from fastapi import FastAPI

from . import downloads_api, files_api, organize_api, settings_api, system, tools_api


def register(app: FastAPI) -> None:
    for module in (system, settings_api, tools_api, downloads_api, files_api, organize_api):
        app.include_router(module.router, prefix="/api")
```

`backend/mymusic/context.py`:
- импорт `from .organize.service import OrganizerService`;
- в `AppContext` новое поле `organizer: Optional[OrganizerService] = None` (после `preview`);
- в `build_context` новый параметр `engine_factory: Optional[Callable[..., Any]] = None` (последним);
- после создания `preview` и до `AppContext(...)`:

```python
    organizer = OrganizerService(
        settings=settings, secrets=secret_store, tools=tools, paths=paths, db=db, bus=bus,
        jobs=jobs, prober=prober, engine_factory=engine_factory,
    )
    downloads.on_job_done = organizer.enqueue_job
```

- в вызове `AppContext(...)` передать `organizer=organizer`;
- строку `context.services.append(downloads)` заменить на `context.services.extend([organizer, downloads])`.

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic backend/tests
git commit -m "Add organize API and wire organizer into the app context"
```

---

### Task 5: Точка входа, экспорт OpenAPI, README бэкенда

**Files:**
- Create: `backend/mymusic/__main__.py`, `backend/mymusic/openapi.py`, `backend/README.md`
- Test: `backend/tests/test_main.py`

**Interfaces:**
- Produces: `python -m mymusic [--port N] [--data-dir PATH] [--dev] [--token T] [--verbose] [--openapi FILE]`. Токен из `MYMUSIC_TOKEN` (или `--token` только с `--dev`); без токена выход 2. Дополнительные origin из `MYMUSIC_ORIGINS` через запятую. Родитель из `MYMUSIC_PARENT_PID`: если процесс исчез, бэкенд завершается. Печатает в stdout строку `MYMUSIC_READY {"port": N, "pid": P}`. Код выхода из `ctx.request_exit` (75 для перезапуска). `export_openapi(path) -> dict`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_main.py`

```python
"""Запуск бэкенда отдельным процессом."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time

import httpx

from mymusic.openapi import export_openapi

TOKEN = "main-test-token-123456"


def start(tmp_path, extra_env=None, args=()):
    env = dict(os.environ)
    env.pop("MYMUSIC_TOKEN", None)
    env.update(extra_env or {})
    return subprocess.Popen(
        [sys.executable, "-m", "mymusic", "--port", "0", "--data-dir", str(tmp_path / "data"), *args],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, text=True, encoding="utf-8",
    )


def read_ready(process, timeout=60):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        line = process.stdout.readline()
        if line.startswith("MYMUSIC_READY "):
            return json.loads(line.split(" ", 1)[1])
        if not line and process.poll() is not None:
            break
    raise AssertionError(f"нет строки готовности: {process.stderr.read()}")


def test_without_token_exits_with_2(tmp_path):
    process = start(tmp_path)
    assert process.wait(60) == 2


def test_ready_line_health_and_restart(tmp_path):
    process = start(tmp_path, {"MYMUSIC_TOKEN": TOKEN})
    try:
        ready = read_ready(process)
        base = f"http://127.0.0.1:{ready['port']}"
        headers = {"Authorization": f"Bearer {TOKEN}"}
        health = httpx.get(f"{base}/api/health", headers=headers, timeout=30)
        assert health.status_code == 200 and health.json()["pid"] == ready["pid"]
        assert httpx.get(f"{base}/api/health", timeout=30).status_code == 401
        assert httpx.post(f"{base}/api/system/restart", headers=headers, timeout=30).json() == {"ok": True}
        assert process.wait(60) == 75
    finally:
        if process.poll() is None:
            process.kill()


def test_parent_watchdog(tmp_path):
    parent = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
    process = start(tmp_path, {"MYMUSIC_TOKEN": TOKEN, "MYMUSIC_PARENT_PID": str(parent.pid)})
    try:
        read_ready(process)
        parent.kill()
        parent.wait(10)
        assert process.wait(30) == 0
    finally:
        for proc in (process, parent):
            if proc.poll() is None:
                proc.kill()


def test_export_openapi(tmp_path):
    target = tmp_path / "openapi.json"
    schema = export_openapi(target)
    assert "/api/probe" in schema["paths"]
    assert "/api/organize/decisions" in schema["paths"]
    assert json.loads(target.read_text(encoding="utf-8"))["info"]["title"] == "My Music"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_main.py -q`
Expected: FAIL (`No module named mymusic.__main__` у подпроцесса и `ModuleNotFoundError: mymusic.openapi`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/__main__.py`

```python
"""Запуск бэкенда: python -m mymusic.

Оболочка Tauri передаёт токен в MYMUSIC_TOKEN и свой PID в
MYMUSIC_PARENT_PID, читает из stdout строку MYMUSIC_READY с портом.
Код выхода 75 означает просьбу перезапустить бэкенд.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import logging
import os
import secrets
import socket
import sys
import threading
import time
from pathlib import Path
from typing import Optional

from .paths import AppPaths, default_root

log = logging.getLogger("mymusic.main")


def parse_args(argv: Optional[list[str]]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="mymusic", description="Бэкенд My Music")
    parser.add_argument("--port", type=int, default=0, help="порт на 127.0.0.1, 0 значит любой свободный")
    parser.add_argument("--data-dir", help="папка данных, по умолчанию %%LOCALAPPDATA%%\\MyMusic")
    parser.add_argument("--dev", action="store_true", help="режим разработки: токен можно задать флагом")
    parser.add_argument("--token", help="токен API, только вместе с --dev")
    parser.add_argument("--verbose", action="store_true", help="лог ещё и в консоль")
    parser.add_argument("--openapi", help="записать схему OpenAPI в файл и выйти")
    return parser.parse_args(argv)


def parent_alive(pid: int) -> bool:
    if sys.platform == "win32":
        synchronize = 0x00100000
        handle = ctypes.windll.kernel32.OpenProcess(synchronize, False, pid)
        if not handle:
            return False
        try:
            return ctypes.windll.kernel32.WaitForSingleObject(handle, 0) == 0x102  # WAIT_TIMEOUT
        finally:
            ctypes.windll.kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def watch_parent(pid: int, on_gone) -> None:
    def loop() -> None:
        while parent_alive(pid):
            time.sleep(2)
        log.warning("родительский процесс %s завершился, бэкенд останавливается", pid)
        on_gone()

    threading.Thread(target=loop, name="parent-watchdog", daemon=True).start()


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    if args.openapi:
        from .openapi import export_openapi

        export_openapi(Path(args.openapi))
        return 0

    paths = AppPaths(Path(args.data_dir) if args.data_dir else default_root()).ensure()
    # Свежий yt-dlp из папки данных должен встать в sys.path до первого импорта.
    from .ytdlp_runtime import RuntimePackages

    runtime = RuntimePackages(paths.packages)
    runtime.activate()

    from .logs import setup_logging

    setup_logging(paths.logs, verbose=args.verbose)
    token = os.environ.get("MYMUSIC_TOKEN") or (args.token if args.dev else None)
    if not token and args.dev:
        token = secrets.token_hex(16)
        print(f"MYMUSIC_TOKEN {token}", flush=True)
    if not token:
        print("нужен токен в переменной MYMUSIC_TOKEN", file=sys.stderr)
        return 2

    import uvicorn

    from .app import create_app
    from .context import DEFAULT_ORIGINS, build_context

    extra = {item.strip() for item in os.environ.get("MYMUSIC_ORIGINS", "").split(",") if item.strip()}
    ctx = build_context(paths, token, origins=frozenset(DEFAULT_ORIGINS | extra), runtime=runtime)
    app = create_app(ctx)

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", args.port))
    sock.listen(128)
    port = sock.getsockname()[1]

    config = uvicorn.Config(app, log_config=None, access_log=False, lifespan="on", ws="websockets")
    server = uvicorn.Server(config)
    exit_code = {"value": 0}

    def request_exit(code: int) -> None:
        exit_code["value"] = code
        server.should_exit = True

    ctx.exit_handler = request_exit
    parent = os.environ.get("MYMUSIC_PARENT_PID")
    if parent and parent.isdigit():
        watch_parent(int(parent), lambda: request_exit(0))

    log.info("бэкенд слушает 127.0.0.1:%s", port)
    # Сокет уже слушает: подключения до старта сервера подождут в очереди.
    print(f"MYMUSIC_READY {json.dumps({'port': port, 'pid': os.getpid()})}", flush=True)
    try:
        server.run(sockets=[sock])
    finally:
        ctx.bus.close()
        ctx.db.close()
    return exit_code["value"]


if __name__ == "__main__":
    raise SystemExit(main())
```

**File:** `backend/mymusic/openapi.py`

```python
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
```

**File:** `backend/README.md`

````markdown
# Бэкенд My Music

Python-процесс, который запускает оболочка Tauri. Внутри FastAPI на
`127.0.0.1`, загрузка через yt-dlp, организация через music-tidy.

## Установка для разработки

```powershell
cd E:\Claude_projects\my-music\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ..\..\music-files-app
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
```

## Запуск

```powershell
$env:MYMUSIC_TOKEN = "dev-token"
.\.venv\Scripts\python.exe -m mymusic --port 8765 --verbose
```

Без токена бэкенд не стартует. В stdout печатается строка
`MYMUSIC_READY {"port": ..., "pid": ...}`, по ней оболочка узнаёт порт.
Режим `--dev` без переменной сам придумывает токен и печатает его.

| Переменная | Зачем |
|---|---|
| `MYMUSIC_TOKEN` | токен API: заголовок `Authorization: Bearer` или параметр `t` |
| `MYMUSIC_PARENT_PID` | PID оболочки: если она исчезла, бэкенд завершается |
| `MYMUSIC_ORIGINS` | дополнительные разрешённые Origin через запятую |

Код выхода 75 означает «перезапустите меня» (после обновления yt-dlp).

## Данные

`%LOCALAPPDATA%\MyMusic`: `app.db`, `musictidy\` (кэш, журналы, выбор),
`runtime\packages\` (обновлённый yt-dlp), `tools\`, `cache\preview\`, `logs\`.

## Тесты

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Сеть тестам не нужна: yt-dlp, ytmusicapi, MusicBrainz и SponsorBlock подменяются.
Тестовые аудиофайлы генерирует ffmpeg из PATH.

## Схема API

```powershell
.\.venv\Scripts\python.exe -m mymusic --openapi ..\app\src\api\openapi.json
```
````

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/__main__.py backend/mymusic/openapi.py backend/README.md backend/tests/test_main.py
git commit -m "Add backend entry point with ready line, parent watchdog and OpenAPI export"
```
