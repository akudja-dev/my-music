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
from musictidy.engine import Clients, Engine, GroupResult, describe, journals, parse_release_id, undo_run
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
    problem_dto,
    relative,
    warning_dto,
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


class LibraryUnavailable(RuntimeError):
    """Медиатека задана, но не отвечает: сетевой диск выключен или пропала сеть."""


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
        collection: Any = None,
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
        self.collection = collection
        self.decisions = DecisionStore(db)
        self.runs = RunStore(db)
        self.queue = TaskQueue(on_busy=self._on_busy)
        self.manual = ManualRuns(self)
        self._clients: Optional[Clients] = None
        self._clients_key: Optional[tuple] = None
        self._clients_lock = threading.Lock()
        self._told: set[str] = set()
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

    def library(self, *, reachable: bool = True) -> tuple[Path, Path]:
        """Куда раскладывать и где входящие. Раскладка идёт в медиатеку, если она задана.

        reachable=False не трогает сеть: путь нужен только для показа.
        """
        library = self.settings.get().library
        inbox = self.inbox()
        target = library.collection_path()
        if target is None:
            return library.root_path(), inbox
        if reachable and not target.is_dir():
            raise LibraryUnavailable(f"медиатека не отвечает: {target}")
        return target, inbox

    def inbox(self) -> Path:
        library = self.settings.get().library
        root, inbox = library.root_path(), library.inbox_path()
        if root is None or inbox is None:
            raise RuntimeError("сначала выберите папку библиотеки в настройках")
        inbox.mkdir(parents=True, exist_ok=True)
        return inbox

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
                problem = warning_dto(event)
                calm = problem.code == "caa_unavailable"
                if calm:
                    # Недоступный archive.org не новость для каждой загрузки: говорим один раз за запуск.
                    if problem.code in self._told:
                        return
                    self._told.add(problem.code)
                self.bus.publish("notice", {"level": "info" if calm else "warning", "message": problem.message})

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
        if self.collection is not None:
            self.collection.rescan()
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
            doubles: list[tuple[Path, str]] = []
            if job_id is not None:
                ready, doubles = self.screen_doubles(ready, root, job_id)
            moves = planned_moves(ready + leftover)
            result = engine.apply(ready + leftover, root, protect=[inbox])
        applied = set(result.applied_groups)
        journal = self.record_journal(result, source=source, job_id=job_id, title=title, root=root)
        self.update_items(moves, applied)
        for path, found in doubles:
            item = self.jobs.item_by_file(str(path))
            if item is not None:
                self.jobs.update_item(item.id, organize_note=f"уже есть в медиатеке: {found}")
        for group in pending:
            self.decisions.add(group.group_id, job_id, [str(track.path) for track in group.candidate.tracks],
                               describe(group.candidate))
            self._cache[group.group_id] = group
            self._note(group, "требует решения")
        if pending:
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})
        self._settle_decisions(files)
        self.bus.publish("inbox", {})
        counts = {
            "groups": len(groups), "applied": sum(1 for group in ready if group.group_id in applied),
            "pending": len(pending), "unsorted": len(leftover), "missing": len(result.missing),
            "files_moved": result.stats.files_moved, "duplicates": len(doubles),
        }
        return {"journal": journal, "counts": counts, "pending": [group.group_id for group in pending]}

    def screen_doubles(self, groups: list[GroupResult], root: Path,
                       job_id: str) -> tuple[list[GroupResult], list[tuple[Path, str]]]:
        """Убирает из плана треки, запись которых уже лежит в медиатеке. Они ждут во входящих.

        Сверка по отпечатку ловит то, что не видно по названию: другая письменность,
        перезалив под другим заголовком. Трек, который пользователь качает повторно
        сознательно, не проверяется.
        """
        if self.collection is None:
            return groups, []
        job = self.jobs.job(job_id)
        keep = {_norm(item.file_path) for item in (job.items if job else [])
                if item.keep_duplicate and item.file_path}
        kept: list[GroupResult] = []
        doubles: list[tuple[Path, str]] = []
        for group in groups:
            plans = []
            for track_plan in group.plan.track_plans:
                path = track_plan.track.path
                found = None
                if _norm(path) not in keep:
                    tags = track_plan.new_tags
                    found = self.collection.same_recording(
                        path, track_plan.target_path, root, tags.artist, tags.albumartist,
                        track_plan.track.duration,
                    )
                if found is None:
                    plans.append(track_plan)
                else:
                    doubles.append((path, str(Path(found.path))))
            if len(plans) != len(group.plan.track_plans):
                group.plan.track_plans = plans
            if plans:
                kept.append(group)
        return kept, doubles

    def enqueue_job(self, job_id: str) -> Future:
        job = self.jobs.job(job_id)
        label = f"Организация «{job.title}»" if job else "Организация загрузки"
        return self.queue.submit(PRIORITY_DOWNLOAD, label, lambda: self._organize_job(job_id))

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
        except LibraryUnavailable as exc:
            # Не сбой: файлы целы и ждут во входящих, пока сеть не вернётся.
            for path in files:
                item = self.jobs.item_by_file(str(path))
                if item is not None:
                    self.jobs.update_item(item.id, organize_note="медиатека не отвечала")
            self.bus.publish("notice", {"level": "warning",
                                        "message": f"«{job.title}» ждёт во входящих: {exc}"})
            return self._set_job(job_id, "in_inbox", {"error": str(exc)})
        except Exception as exc:  # noqa: BLE001
            log.exception("организация задания %s", job_id)
            self.bus.publish("notice", {"level": "error",
                                        "message": f"Организация «{job.title}» не удалась: {exc}"})
            return self._set_job(job_id, "failed", {"error": str(exc)})
        counts = outcome["counts"]
        waiting = counts["unsorted"] or counts["duplicates"]
        state = "needs_decision" if counts["pending"] else ("in_inbox" if waiting else "done")
        job = self._set_job(job_id, state, counts, outcome["journal"])
        if counts["duplicates"]:
            self.bus.publish("notice", {"level": "info", "job_id": job_id, "message": (
                f"«{job.title}»: уже есть в медиатеке ({counts['duplicates']}), файлы ждут во входящих")})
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
        root, _ = self.library(reachable=False)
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
        root, _ = self.library(reachable=False)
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
        inbox = self.inbox()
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
        inbox = self.inbox()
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
        self._settle_decisions(files)
        self.bus.publish("inbox", {})
        return {"journal": journal, "moved": result.stats.files_moved, "errors": errors}

    def trash(self, paths: Iterable[str]) -> int:
        from send2trash import send2trash

        files = self._inbox_paths(paths)
        for path in files:
            send2trash(str(path))
        self._settle_decisions(files)
        self.bus.publish("inbox", {})
        return len(files)

    def assign(self, paths: Iterable[str], release: str) -> Future:
        """Файлы входящих по указанному релизу MusicBrainz: каждая их группа сопоставляется с ним."""
        if parse_release_id(release) is None:
            raise ValueError("нужна ссылка или ID релиза MusicBrainz, а не исполнителя или записи")
        files = self._inbox_paths(paths)
        return self.queue.submit(PRIORITY_USER, "Указанный релиз", lambda: self._assign(files, release))

    def _assign(self, files: list[Path], release: str) -> dict[str, Any]:
        root, inbox = self.library()
        config = self.config(for_downloads=False)
        resolved: list[GroupResult] = []
        errors: list[str] = []
        with self.engine(config) as engine:
            scan = engine.scan(files=files)
            for candidate in group_tracks(scan.tracks, config):
                group = GroupResult(choice_key(candidate), candidate, "unsorted")
                try:
                    resolved.append(engine.resolve(group, root, release))
                except Exception as exc:  # noqa: BLE001
                    errors.append(str(exc))
            moves = planned_moves(resolved)
            result = engine.apply(resolved, root, protect=[inbox])
        applied = set(result.applied_groups)
        journal = self.record_journal(result, source="inbox", job_id=None, title="Указанный релиз", root=root)
        self.update_items(moves, applied)
        self._settle_decisions(files)
        self.bus.publish("inbox", {})
        return {"journal": journal, "moved": result.stats.files_moved, "errors": errors}

    def _settle_decisions(self, files: Iterable[Path]) -> None:
        """Решения, чьи файлы разобрали иначе (принять, релиз, корзина), больше не ждут выбора."""
        gone = {_norm(path) for path in files if not Path(path).exists()}
        if not gone:
            return
        settled = [record for record in self.decisions.pending()
                   if any(_norm(path) in gone for path in record.files)
                   and not any(Path(path).exists() for path in record.files)]
        for record in settled:
            self.decisions.set_state(record.group_id, "resolved")
            self._cache.pop(record.group_id, None)
            if record.job_id:
                self._refresh_job(record.job_id)
        if settled:
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})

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
        self._reopen_decisions(path)
        self.manual.reopen(path)
        self.bus.publish("journals", {})
        if self.collection is not None:
            self.collection.rescan()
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

    def _reopen_decisions(self, journal: Path) -> None:
        """Откат вернул файлы решённой группы во входящие: группа снова ждёт выбора."""
        back = {_norm(entry["src"]) for entry in read_entries(journal)
                if entry.get("op") == "move" and entry.get("src")}
        reopened = [record for record in self.decisions.closed()
                    if record.files and all(_norm(path) in back and Path(path).is_file() for path in record.files)]
        for record in reopened:
            self.decisions.set_state(record.group_id, "pending")
            if record.job_id:
                self._set_job(record.job_id, "needs_decision")
        if reopened:
            self.bus.publish("decisions", {"count": len(self.decisions.pending())})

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
            return [problem_dto(problem) for problem in engine.check()]
        finally:
            engine.close()

    def predict(self, request: PredictRequest) -> PredictionDTO:
        probe = self.prober.get(request.probe_id) if self.prober is not None else None
        if probe is None:
            raise LookupError("превью устарело, откройте ссылку заново")
        root, _ = self.library(reachable=False)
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
