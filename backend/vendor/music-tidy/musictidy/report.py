"""Отчёты: консольная сводка и JSON."""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable

from rich.table import Table

from .models import AlbumPlan, RunStats, Track
from .ui import console


# Подписи действий различаются по режимам: в просмотре ничего ещё
# не произошло, и прошедшее время читалось бы как выполненная работа.
_ACTION_LABELS = {
    "files_moved": ("Файлов перемещено", "Файлов будет перемещено"),
    "files_tagged": ("Файлов с обновлёнными тегами", "Файлам обновятся теги"),
    "covers_embedded": ("Обложек встроено", "Обложек будет встроено"),
    "covers_written": ("Файлов cover.jpg записано", "Файлов cover.jpg будет записано"),
    "artist_images": ("Фото исполнителей записано", "Фото исполнителей будет записано"),
}


def print_summary(stats: RunStats, dry_run: bool) -> None:
    title = "Сводка прогона" if not dry_run else "Что будет сделано (просмотр)"
    table = Table(title=title, show_header=False, box=None)
    rows: list[tuple[str, int]] = [
        ("Просканировано файлов", stats.scanned),
        ("Не прочитано", stats.unreadable),
        ("Групп", stats.groups),
        ("Опознано автоматически", stats.auto_matched),
        ("Выбрано вручную", stats.manually_matched),
        ("Не опознано", stats.unsorted),
        ("Фингерпринтов посчитано", stats.fingerprints),
    ]
    for field, (done, planned) in _ACTION_LABELS.items():
        rows.append((planned if dry_run else done, getattr(stats, field)))
    rows.extend(
        [
            ("Сетевых сбоев", stats.network_failures),
            ("Ошибок", stats.errors),
        ]
    )
    for label, value in rows:
        table.add_row(label, str(value))
    console.print(table)
    if dry_run:
        console.print(
            "[yellow]Ничего не изменено: это предварительный просмотр. "
            "Файлы останутся как есть, пока не запустите с флагом --apply.[/yellow]"
        )


def print_problems(
    plans: Iterable[AlbumPlan],
    unreadable: list[Track],
    limit: int = 20,
    skip_unmatched: bool = False,
) -> None:
    """Показывает, что осталось без внимания.

    В режиме только переименования неопознаны все файлы по определению,
    и такой список это весь прогон целиком, а не то, что требует внимания.
    """
    rows: list[tuple[str, str]] = []
    for plan in plans:
        if not skip_unmatched and plan.status in ("unsorted", "error", "skipped"):
            reason = plan.reason or "нет подходящего релиза"
            # Для одиночного трека папка ничего не говорит: нужен файл.
            if plan.candidate.size == 1:
                rows.append((str(plan.candidate.tracks[0].path), reason))
            else:
                rows.append(
                    (
                        f"{plan.candidate.source_dir} ({plan.candidate.size} файлов)",
                        reason,
                    )
                )
    for track in unreadable:
        rows.append((str(track.path), track.error or "файл не читается"))

    if not rows:
        return

    table = Table(title="Требует внимания", show_lines=False)
    table.add_column("Путь", overflow="fold")
    table.add_column("Причина", overflow="fold")
    for path, reason in rows[:limit]:
        table.add_row(path, reason)
    if len(rows) > limit:
        table.add_row("...", f"ещё {len(rows) - limit}")
    console.print(table)


def build_report(
    root: Path,
    plans: list[AlbumPlan],
    unreadable: list[Track],
    stats: RunStats,
    dry_run: bool,
) -> dict[str, Any]:
    groups: list[dict[str, Any]] = []
    for plan in plans:
        entry: dict[str, Any] = {
            "dir": str(plan.candidate.source_dir),
            "status": plan.status,
            "reason": plan.reason,
            "score": round(plan.score, 4) if plan.match else None,
            "tracks": len(plan.candidate.tracks),
            "cover_source": plan.cover_source,
        }
        if plan.match:
            entry["release"] = {
                "id": plan.match.release_id,
                "title": plan.match.title,
                "artist": plan.match.artist,
                "date": plan.match.date,
                "country": plan.match.country,
                "breakdown": plan.match.breakdown,
            }
        entry["files"] = [
            {
                "from": str(tp.track.path),
                "to": str(tp.target_path),
                "moves": tp.moves,
                "tag_changes": sorted(tp.changes.keys()),
                "new_art": tp.needs_art,
            }
            for tp in plan.track_plans
        ]
        if not entry["files"]:
            # У неопознанной группы плана нет, но знать, какие это файлы,
            # нужнее всего именно тут: разбираться придётся руками.
            entry["files"] = [
                {
                    "from": str(track.path),
                    "to": None,
                    "moves": False,
                    "tag_changes": [],
                    "new_art": False,
                    "title": track.tags.title,
                    "artist": track.tags.artist,
                    "duration": round(track.duration, 1),
                }
                for track in plan.candidate.tracks
            ]
        groups.append(entry)

    return {
        "generated": datetime.now().isoformat(timespec="seconds"),
        "root": str(root),
        "dry_run": dry_run,
        "stats": stats.to_dict(),
        "unreadable": [{"path": str(t.path), "error": t.error} for t in unreadable],
        "groups": groups,
    }


def write_report(path: Path, payload: dict[str, Any]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return path
