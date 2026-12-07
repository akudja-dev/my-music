"""Консольный интерфейс на rich."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Iterable, Optional

from rich.console import Console
from rich.panel import Panel
from rich.progress import (
    BarColumn,
    MofNCompleteColumn,
    Progress,
    SpinnerColumn,
    TextColumn,
    TimeElapsedColumn,
)
from rich.prompt import Confirm, Prompt
from rich.table import Table
from rich.text import Text

from .models import AlbumCandidate, AlbumPlan, ReleaseMatch

console = Console(highlight=False)

SKIP = "skip"
ABORT = "abort"


def banner(version: str) -> None:
    console.print(
        Panel.fit(
            Text.from_markup(
                f"[bold]music-tidy[/bold] {version}\n"
                "Порядок в именах, тегах и обложках музыкальной библиотеки"
            ),
            border_style="cyan",
        )
    )


def ask_library_path(default: Optional[str] = None) -> Path:
    """Спрашивает путь к папке с музыкой и проверяет его."""
    while True:
        raw = Prompt.ask(
            "[bold]Путь к папке с музыкой[/bold]",
            default=default or "",
            show_default=bool(default),
        )
        raw = (raw or "").strip().strip('"').strip("'")
        if not raw:
            console.print("[yellow]Путь не может быть пустым[/yellow]")
            continue
        path = Path(raw).expanduser()
        if not path.exists():
            console.print(f"[red]Папка не найдена:[/red] {path}")
            continue
        if not path.is_dir():
            console.print(f"[red]Это не папка:[/red] {path}")
            continue
        return path.resolve()


def progress_bar(description: str) -> Progress:
    return Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        BarColumn(),
        MofNCompleteColumn(),
        TimeElapsedColumn(),
        console=console,
        transient=True,
    )


def warn(message: str) -> None:
    console.print(f"[yellow]{message}[/yellow]")


def error(message: str) -> None:
    console.print(f"[red]{message}[/red]")


def info(message: str) -> None:
    console.print(message)


def success(message: str) -> None:
    console.print(f"[green]{message}[/green]")


def describe_candidate(candidate: AlbumCandidate) -> str:
    artist = candidate.guessed_artist or "исполнитель неизвестен"
    album = candidate.guessed_album or "альбом неизвестен"
    return f"{artist} / {album} ({candidate.size} файлов)\n{candidate.source_dir}"


def choose_release(
    candidate: AlbumCandidate, options: list[ReleaseMatch], limit: int = 5
) -> Optional[ReleaseMatch] | str:
    """Интерактивный выбор релиза.

    Возвращает выбранный релиз, SKIP или ABORT.
    """
    shown = options[:limit]
    console.print()
    console.print(Panel(describe_candidate(candidate), title="Спорная группа", border_style="yellow"))

    table = Table(box=None, pad_edge=False)
    table.add_column("№", justify="right", style="bold")
    table.add_column("Скор", justify="right")
    table.add_column("Релиз")
    for index, match in enumerate(shown, start=1):
        table.add_row(str(index), f"{match.score:.2f}", match.describe())
    console.print(table)

    choices = [str(i) for i in range(1, len(shown) + 1)] + ["s", "q"]
    answer = Prompt.ask(
        "Выбор: номер релиза, [bold]s[/bold] пропустить, [bold]q[/bold] прервать выбор",
        choices=choices,
        default="s",
        show_choices=False,
    )
    if answer == "s":
        return SKIP
    if answer == "q":
        return ABORT
    return shown[int(answer) - 1]


def show_plan_preview(plans: Iterable[AlbumPlan], limit: int = 40, dry_run: bool = True) -> None:
    """Печатает предполагаемые изменения."""
    title = "Планируемые изменения (ещё не применены)" if dry_run else "Изменения"
    table = Table(title=title, show_lines=False)
    table.add_column("Статус", no_wrap=True)
    table.add_column("Скор", justify="right", no_wrap=True)
    table.add_column("Было", overflow="fold")
    table.add_column("Станет", overflow="fold")

    shown = 0
    for plan in plans:
        for track_plan in plan.track_plans:
            if shown >= limit:
                table.add_row("...", "", "остальное скрыто", "")
                console.print(table)
                return
            if not track_plan.moves and not track_plan.changes and not track_plan.needs_art:
                continue
            table.add_row(
                _status_label(plan.status),
                f"{plan.score:.2f}" if plan.match else "-",
                str(track_plan.track.path.name),
                str(track_plan.target_path.name)
                + ("" if track_plan.moves else "  (имя без изменений)"),
            )
            shown += 1
    if shown == 0:
        console.print("[green]Изменений не требуется[/green]")
        return
    console.print(table)


def _status_label(status: str) -> str:
    return {
        "auto": "[green]авто[/green]",
        "chosen": "[cyan]выбрано[/cyan]",
        "ask": "[yellow]спорно[/yellow]",
        "unsorted": "[red]не опознано[/red]",
        "error": "[red]ошибка[/red]",
        "skipped": "пропущено",
    }.get(status, status)


def confirm_apply(count: int) -> bool:
    return Confirm.ask(
        f"Применить изменения к [bold]{count}[/bold] файлам?", default=False
    )


def supports_unicode() -> bool:
    return (sys.stdout.encoding or "").lower().startswith("utf")
