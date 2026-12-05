"""Задания и история загрузок в SQLite."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Iterable, Optional

from ..db import Database
from ..models import DownloadOptions
from ..util import norm as _normcase, now as _now
from .errors import ACTIONS
from .models import ErrorInfo, HistoryItem, Job, JobItem, TagGuess

JOB_FIELDS = {
    "title", "subtitle", "thumbnail", "state", "error", "error_code", "organize_state",
    "organize_summary", "journal", "folder",
}
ITEM_FIELDS = {
    "state", "progress", "downloaded_bytes", "total_bytes", "speed", "eta", "file_path",
    "final_path", "organize_note", "error", "error_code", "title", "tags",
}
ITEM_COLUMNS = (
    "id", "job_id", "idx", "url", "extractor", "video_id", "title", "tags", "cover_url", "duration",
    "state", "progress", "file_path", "updated_at", "keep_duplicate",
)


def _error(code: Optional[str], message: Optional[str]) -> Optional[ErrorInfo]:
    if not message:
        return None
    code = code or "unknown"
    return ErrorInfo(code=code, message=message, action=ACTIONS.get(code))


def _whole(value: Optional[float]) -> Optional[int]:
    """Байты целые: строки до исправления хранят дробную оценку размера HLS."""
    return None if value is None else round(value)


class JobStore:
    def __init__(self, db: Database) -> None:
        self.db = db

    # --- Запись ------------------------------------------------------------

    def insert(self, job: dict[str, Any], items: list[dict[str, Any]]) -> None:
        with self.db.transaction() as conn:
            conn.execute(
                "INSERT INTO jobs(id, created_at, updated_at, source_url, title, subtitle, thumbnail, "
                "kind, mode, options, album, folder, state) VALUES(:id, :created_at, :updated_at, "
                ":source_url, :title, :subtitle, :thumbnail, :kind, :mode, :options, :album, :folder, :state)",
                job,
            )
            for item in items:
                conn.execute(self._item_sql(), self._item_row(item))

    def insert_items(self, items: list[dict[str, Any]]) -> None:
        with self.db.transaction() as conn:
            for item in items:
                conn.execute(self._item_sql(), self._item_row(item))

    @staticmethod
    def _item_sql() -> str:
        columns = ", ".join(ITEM_COLUMNS)
        values = ", ".join(f":{name}" for name in ITEM_COLUMNS)
        return f"INSERT INTO job_items({columns}) VALUES({values})"

    @staticmethod
    def _item_row(item: dict[str, Any]) -> dict[str, Any]:
        row = {name: item.get(name) for name in ITEM_COLUMNS}
        row["progress"] = row["progress"] or 0.0
        row["updated_at"] = row["updated_at"] or _now()
        row["keep_duplicate"] = 1 if row["keep_duplicate"] else 0
        return row

    def update_job(self, job_id: str, **fields: Any) -> None:
        self._update("jobs", JOB_FIELDS, job_id, fields)

    def update_item(self, item_id: str, **fields: Any) -> None:
        self._update("job_items", ITEM_FIELDS, item_id, fields)

    def _update(self, table: str, allowed: set[str], row_id: str, fields: dict[str, Any]) -> None:
        unknown = set(fields) - allowed
        if unknown:
            raise ValueError(f"нельзя обновить поля {sorted(unknown)}")
        values = {key: (json.dumps(value, ensure_ascii=False) if isinstance(value, dict) else value)
                  for key, value in fields.items()}
        values["updated_at"] = _now()
        assignments = ", ".join(f"{key} = :{key}" for key in values)
        self.db.execute(f"UPDATE {table} SET {assignments} WHERE id = :row_id", {**values, "row_id": row_id})

    def hide_job(self, job_id: str) -> bool:
        """Убирает задание из очереди. Треки остаются: на них держится история."""
        return self.db.execute("UPDATE jobs SET hidden = 1 WHERE id = ? AND hidden = 0", (job_id,)).rowcount > 0

    # --- Чтение ------------------------------------------------------------

    def item(self, item_id: str) -> Optional[JobItem]:
        row = self.db.query_one("SELECT * FROM job_items WHERE id = ?", (item_id,))
        return self._to_item(row) if row else None

    def job_items(self, job_id: str) -> list[JobItem]:
        rows = self.db.query("SELECT * FROM job_items WHERE job_id = ? ORDER BY idx", (job_id,))
        return [self._to_item(row) for row in rows]

    def job(self, job_id: str) -> Optional[Job]:
        row = self.db.query_one("SELECT * FROM jobs WHERE id = ?", (job_id,))
        return self._to_job(row) if row else None

    def jobs(self, active_only: bool = False, limit: int = 200) -> list[Job]:
        sql = "SELECT * FROM jobs WHERE hidden = 0"
        if active_only:
            sql += " AND state IN ('queued', 'running', 'paused')"
        sql += " ORDER BY created_at DESC LIMIT ?"
        rows = self.db.query(sql, (limit,))
        # Треки всех заданий одним запросом: иначе это N+1 под локом базы.
        items = self._items_for([row["id"] for row in rows])
        return [self._to_job(row, items.get(row["id"], [])) for row in rows]

    def _items_for(self, job_ids: list[str]) -> dict[str, list[JobItem]]:
        if not job_ids:
            return {}
        marks = ", ".join("?" for _ in job_ids)
        rows = self.db.query(
            f"SELECT * FROM job_items WHERE job_id IN ({marks}) ORDER BY idx", tuple(job_ids)
        )
        grouped: dict[str, list[JobItem]] = {}
        for row in rows:
            grouped.setdefault(row["job_id"], []).append(self._to_item(row))
        return grouped

    def items_in(self, states: Iterable[str]) -> list[JobItem]:
        states = list(states)
        marks = ", ".join("?" for _ in states)
        rows = self.db.query(f"SELECT * FROM job_items WHERE state IN ({marks})", tuple(states))
        return [self._to_item(row) for row in rows]

    def queued_items(self, limit: int) -> list[JobItem]:
        rows = self.db.query(
            "SELECT i.* FROM job_items i JOIN jobs j ON j.id = i.job_id "
            "WHERE i.state = 'queued' AND j.hidden = 0 ORDER BY j.created_at, i.idx LIMIT ?",
            (limit,),
        )
        return [self._to_item(row) for row in rows]

    def finished_job_ids(self) -> list[str]:
        rows = self.db.query(
            "SELECT id FROM jobs WHERE hidden = 0 AND state IN ('done', 'partial', 'failed', 'canceled') "
            "AND (organize_state IS NULL OR organize_state NOT IN ('pending', 'running'))"
        )
        return [row["id"] for row in rows]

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

    # --- Архив и история ---------------------------------------------------

    def archive_has(self, extractor: str, video_id: str) -> bool:
        row = self.db.query_one(
            "SELECT 1 FROM archive WHERE extractor = ? AND video_id = ?", (extractor.lower(), video_id)
        )
        return row is not None

    def archive_add(self, extractor: str, video_id: str, item_id: str, path: Optional[str]) -> None:
        self.db.execute(
            "INSERT OR REPLACE INTO archive(extractor, video_id, item_id, path, downloaded_at) "
            "VALUES(?, ?, ?, ?, ?)",
            (extractor.lower(), video_id, item_id, path, _now()),
        )

    def history(self, query: str = "", limit: int = 100, offset: int = 0) -> list[HistoryItem]:
        needle = query.strip().casefold()
        sql = ("SELECT * FROM job_items WHERE state = 'done' AND (file_path IS NOT NULL OR final_path IS NOT NULL) "
               "ORDER BY updated_at DESC, idx")
        params: tuple = ()
        if not needle:
            # Без поиска страницу режет SQL: иначе читается и разбирается вся история.
            sql += " LIMIT ? OFFSET ?"
            params = (limit, offset)
        matched: list[JobItem] = []
        for row in self.db.query(sql, params):
            item = self._to_item(row)
            if needle:
                haystack = " ".join(filter(None, [item.title, item.tags.artist, item.tags.album])).casefold()
                if needle not in haystack:
                    continue
            matched.append(item)
        page = matched[offset:offset + limit] if needle else matched
        # exists это stat по сетевой шаре: только для показанной страницы, не для всей таблицы.
        return [HistoryItem(
            item_id=item.id, job_id=item.job_id, title=item.tags.title or item.title,
            artist=item.tags.artist, album=item.tags.album, source_url=item.url,
            path=item.final_path or item.file_path, downloaded_at=item.updated_at,
            exists=bool((item.final_path or item.file_path) and Path(item.final_path or item.file_path).exists()),
        ) for item in page]

    # --- Преобразование ----------------------------------------------------

    @staticmethod
    def _to_item(row) -> JobItem:
        return JobItem(
            id=row["id"], job_id=row["job_id"], idx=row["idx"], url=row["url"],
            extractor=row["extractor"], video_id=row["video_id"], title=row["title"],
            tags=TagGuess.model_validate_json(row["tags"]) if row["tags"] else TagGuess(),
            cover_url=row["cover_url"], duration=row["duration"], state=row["state"],
            progress=row["progress"] or 0.0, downloaded_bytes=_whole(row["downloaded_bytes"]),
            total_bytes=_whole(row["total_bytes"]), speed=row["speed"], eta=row["eta"],
            file_path=row["file_path"], final_path=row["final_path"], organize_note=row["organize_note"],
            error=_error(row["error_code"], row["error"]), updated_at=row["updated_at"],
            keep_duplicate=bool(row["keep_duplicate"]),
        )

    def _to_job(self, row, items: Optional[list[JobItem]] = None) -> Job:
        return Job(
            id=row["id"], created_at=row["created_at"], updated_at=row["updated_at"],
            source_url=row["source_url"], title=row["title"], subtitle=row["subtitle"],
            thumbnail=row["thumbnail"], kind=row["kind"], mode=row["mode"],
            options=DownloadOptions.model_validate_json(row["options"]),
            album=TagGuess.model_validate_json(row["album"]) if row["album"] else None,
            folder=row["folder"], state=row["state"], organize_state=row["organize_state"],
            organize_summary=json.loads(row["organize_summary"]) if row["organize_summary"] else None,
            journal=row["journal"], hidden=bool(row["hidden"]),
            items=self.job_items(row["id"]) if items is None else items,
        )
