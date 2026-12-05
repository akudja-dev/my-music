"""Ручной разбор папки.

Разбор идёт задачами очереди организации по одной группе: после каждой
группы задача ставит в очередь следующий шаг, и всё более срочное
(решения пользователя, задания загрузки) успевает выполниться между ними.
"""

from __future__ import annotations

import logging
import threading
import uuid
from dataclasses import dataclass, field, fields, replace
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator, Optional

from musictidy.engine import Cancelled, Engine, GroupResult
from musictidy.journal import read_entries
from musictidy.models import RunStats

from ..util import norm as _norm
from .dto import (
    ApplyDTO, GroupDTO, ProblemDTO, RunDTO, RunRequest, RunResolveRequest, group_dto, problem_dto, warning_dto,
)
from .queue import PRIORITY_ANALYZE, PRIORITY_APPLY, PRIORITY_USER, RUN_WAIT

log = logging.getLogger("mymusic.organize.runs")

MAX_RUNS = 3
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
    # Какие группы применил каждый журнал: откат журнала возвращает их в план.
    applied_by: dict[str, set[str]] = field(default_factory=dict)
    unreadable: list[str] = field(default_factory=list)
    journals: list[str] = field(default_factory=list)
    cancel: threading.Event = field(default_factory=threading.Event)
    # Воркер очереди меняет группы и проблемы, HTTP-потоки читают их для dto.
    lock: threading.Lock = field(default_factory=threading.Lock)


def _since(stats: RunStats, before: RunStats) -> RunStats:
    """Счётчики, набежавшие после снимка before."""
    return RunStats(**{item.name: getattr(stats, item.name) - getattr(before, item.name) for item in fields(RunStats)})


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

    def all(self) -> list[RunDTO]:
        """Разборы в памяти, новые первыми, без групп: интерфейс подхватывает идущий разбор."""
        with self._lock:
            runs = list(self._runs.values())
        return [self.dto(run, include_groups=False) for run in reversed(runs)]

    def resolve(self, run_id: str, request: RunResolveRequest) -> GroupDTO:
        run = self._require(run_id)
        if request.group_id not in run.groups:
            raise LookupError("группа не найдена")
        future = self.service.queue.submit(PRIORITY_USER, "Решение в разборе", lambda: self._resolve(run, request))
        return future.result(timeout=RUN_WAIT)

    def apply(self, run_id: str, group_ids: list[str]) -> ApplyDTO:
        run = self._require(run_id)
        future = self.service.queue.submit(PRIORITY_APPLY, f"Применяю разбор {run.root.name}",
                                           lambda: self._apply(run, group_ids))
        return future.result(timeout=RUN_WAIT)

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

    def reopen(self, journal: Path) -> None:
        """Откат журнала вернул файлы на прежние места: его группы снова в плане."""
        with self._lock:
            owners = [run for run in self._runs.values() if journal.name in run.applied_by]
        if not owners:
            return
        back = {_norm(entry["dst"]): Path(entry["src"]) for entry in read_entries(journal)
                if entry.get("op") == "move" and entry.get("dst") and entry.get("src")}
        for run in owners:
            with run.lock:
                group_ids = run.applied_by.pop(journal.name, set())
                run.applied -= group_ids
                groups = [(group_id, run.groups.get(group_id)) for group_id in sorted(group_ids)]
            for group_id, group in groups:
                if group is None:
                    continue
                if group.plan is not None:
                    # Перенос запоминает в плане новый путь файла; после отката файл снова на старом.
                    for track_plan in group.plan.track_plans:
                        source = back.get(_norm(track_plan.track.path))
                        if source is not None:
                            track_plan.track.path = source
                self.service.bus.publish("run_group", {
                    "run_id": run.id, "group": group_dto(group, run.library_root).model_dump(mode="json")})
            self._publish(run)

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
        with run.lock:
            run.problems = [problem_dto(problem) for problem in problems]
        fatal = next((p for p in problems if p.fatal), None)
        if fatal is not None:
            return self._finish(run, "failed", fatal.message)
        try:
            scan = run.engine.scan(root=run.root)
        except Cancelled:
            return self._finish(run, "canceled")
        generator = run.engine.analyze(scan, run.library_root)
        with run.lock:
            run.unreadable = [str(track.path) for track in scan.unreadable]
            run.generator = generator
        self._next(run)

    def _next(self, run: ManualRun) -> None:
        self.service.queue.submit(PRIORITY_ANALYZE, f"Разбор {run.root.name}", lambda: self._step(run))

    def _step(self, run: ManualRun) -> None:
        with run.lock:
            analyzing = run.state == "analyzing" and run.generator is not None
            generator = run.generator
        if not analyzing or generator is None:
            return
        try:
            group = next(generator)
        except StopIteration:
            return self._finish(run, "ready")
        except Cancelled:
            return self._finish(run, "canceled")
        except Exception as exc:  # noqa: BLE001
            log.exception("разбор %s", run.root)
            return self._finish(run, "failed", str(exc))
        with run.lock:
            run.groups[group.group_id] = group
        self.service.bus.publish("run_group", {
            "run_id": run.id, "group": group_dto(group, run.library_root).model_dump(mode="json")})
        self._next(run)

    def _resolve(self, run: ManualRun, request: RunResolveRequest) -> GroupDTO:
        with run.lock:
            group = run.groups[request.group_id]
        resolved = self.service.apply_choice(run.engine, group, request, run.library_root)
        with run.lock:
            run.groups[group.group_id] = resolved
        return group_dto(resolved, run.library_root)

    def _apply(self, run: ManualRun, group_ids: list[str]) -> ApplyDTO:
        from .service import planned_moves

        with run.lock:
            selected = [run.groups[group_id] for group_id in group_ids
                        if group_id in run.groups and group_id not in run.applied and run.groups[group_id].applicable]
        moves = planned_moves(selected)
        before = replace(run.engine.stats)
        result = run.engine.apply(selected, run.library_root, protect=[run.inbox])
        # Статистика движка копится весь разбор: журналу и тосту нужны счётчики этого применения.
        result.stats = _since(result.stats, before)
        applied = set(result.applied_groups)
        journal = self.service.record_journal(result, source="manual", job_id=None, title=run.root.name,
                                              root=run.library_root)
        with run.lock:
            run.applied |= applied
            if journal:
                run.journals.append(journal)
                run.applied_by[journal] = applied
        self.service.update_items(moves, applied)
        self.service.bus.publish("inbox", {})
        self._publish(run)
        stats = result.stats
        return ApplyDTO(journal=journal, applied=sorted(applied), missing=result.missing,
                        files_moved=stats.files_moved, files_tagged=stats.files_tagged,
                        covers_embedded=stats.covers_embedded, cancelled=result.cancelled)

    def _finish(self, run: ManualRun, state: str, error: Optional[str] = None) -> None:
        with run.lock:
            run.state = state
            run.error = error
            run.generator = None
        self._publish(run)

    # --- События и модели --------------------------------------------------

    def _sink(self, run: ManualRun):
        def on_event(event: Any) -> None:
            if event.kind in ("stage", "progress", "group"):
                with run.lock:
                    if event.stage:
                        run.stage = event.stage
                    run.current = event.current
                    run.total = event.total
                    stage, current, total = run.stage, run.current, run.total
                self.service.bus.publish_throttled(f"run:{run.id}", "run_progress", {
                    "run_id": run.id, "stage": stage, "current": current,
                    "total": total, "message": event.message,
                })
            elif event.kind == "warning":
                with run.lock:
                    run.problems.append(warning_dto(event))

        return on_event

    def _publish(self, run: ManualRun) -> None:
        self.service.bus.publish("run", self.dto(run, include_groups=False).model_dump(mode="json"),
                                 supersede=f"run:{run.id}")

    def dto(self, run: ManualRun, include_groups: bool = True) -> RunDTO:
        # Снимок под локом: воркер очереди в это время добавляет группы и проблемы,
        # а итерация меняющегося словаря иначе падает с RuntimeError.
        with run.lock:
            groups = list(run.groups.values())
            applied = set(run.applied)
            problems = list(run.problems)
            unreadable = list(run.unreadable)
            journals = list(run.journals)
            state, error = run.state, run.error
            stage, current, total = run.stage, run.current, run.total
        summary: dict[str, int] = {}
        for group in groups:
            summary[group.status] = summary.get(group.status, 0) + 1
        if applied:
            summary["applied"] = len(applied)
        # group_dto читает диски: наружу из-под лока, чтобы не блокировать воркер.
        dto_groups = [group_dto(group, run.library_root, applied=group.group_id in applied)
                      for group in groups] if include_groups else []
        return RunDTO(
            id=run.id, root=str(run.root), mode=run.mode, state=state, error=error,
            created_at=run.created_at, stage=stage, current=current, total=total,
            problems=problems, summary=summary, groups=dto_groups, unreadable=unreadable,
            journals=journals,
        )
