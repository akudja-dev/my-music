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

    def closed(self) -> list[DecisionRecord]:
        rows = self.db.query("SELECT * FROM decisions WHERE state IN ('resolved', 'skipped') ORDER BY created_at")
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
