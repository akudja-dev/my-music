"""Сборка всех стадий в один прогон."""

from __future__ import annotations

import logging
from datetime import datetime
from pathlib import Path
from typing import Optional

from . import ui
from .apply import Applier
from .cache import ResponseCache
from .choices import ChoiceStore
from .config import Config
from .covers import CoverService
from .decisions import capability_problems, classify, remembered_choice
from .fingerprint import Fingerprinter
from .grouping import group_tracks
from .identify import Identifier, split_by_fingerprint
from .journal import Journal
from .models import AlbumPlan, RunStats
from .net import HttpClient
from .planner import Planner
from .providers.coverart import ARCHIVE_HOST, ARCHIVE_UNAVAILABLE, CoverArtArchiveClient
from .providers.deezer import DeezerClient
from .providers.itunes import ITunesClient
from .providers.lastfm import LastFmClient
from .providers.musicbrainz import MusicBrainzClient
from .report import build_report, print_problems, print_summary, write_report
from .scan import scan_library

log = logging.getLogger("musictidy.pipeline")


class Services:
    """Все внешние зависимости прогона в одном месте."""

    def __init__(self, config: Config, stats: RunStats) -> None:
        work = config.work_dir
        work.mkdir(parents=True, exist_ok=True)
        self.cache = ResponseCache(work / "cache.sqlite", config.network.cache_days)
        self.http = HttpClient(
            user_agent=config.user_agent,
            cache=self.cache,
            timeout=config.network.timeout,
            retries=config.network.retries,
        )
        self.mb = MusicBrainzClient(self.http)
        self.lastfm = LastFmClient(self.http, config.credentials.lastfm_api_key)
        self.caa = CoverArtArchiveClient(self.http)
        self.deezer = DeezerClient(self.http)
        self.itunes = ITunesClient(self.http)
        self.fingerprinter = Fingerprinter(
            api_key=config.credentials.acoustid_api_key,
            bin_dir=Path(config.bin_dir),
            enabled=config.use_fingerprint,
        )
        self.covers = CoverService(self.http, self.caa, self.deezer, config, stats, itunes=self.itunes)

    def close(self) -> None:
        self.http.close()
        self.cache.close()


def run(root: Path, config: Config) -> int:
    """Полный прогон. Возвращает код возврата процесса."""
    stats = RunStats()
    services = Services(config, stats)
    journal = Journal(config.work_dir, enabled=not config.dry_run)
    choices = ChoiceStore(config.work_dir / "choices.json", enabled=config.remember_choices)

    try:
        _report_capabilities(config, services)

        tracks, unreadable = _scan(root, config, stats)
        if not tracks:
            ui.warn("Аудиофайлы не найдены")
            return 0

        candidates = group_tracks(tracks, config)

        identifier = Identifier(
            services.mb,
            services.lastfm if config.use_lastfm else None,
            services.fingerprinter,
            config,
            stats,
        )

        if config.fingerprint_only:
            with ui.progress_bar("Считаю отпечатки") as progress:
                progress.add_task("Считаю отпечатки", total=None)
                candidates = split_by_fingerprint(candidates, identifier)

        stats.groups = len(candidates)
        ui.info(f"Групп для разбора: [bold]{len(candidates)}[/bold]")
        planner = Planner(root, config, services.covers, services.lastfm, stats)

        if config.rename_only:
            # Опознавать нечего: режим приводит имена в порядок по тому,
            # что уже лежит на диске.
            decided = [
                (candidate, None, [], "unsorted", "режим только переименования")
                for candidate in candidates
            ]
            stats.unsorted = len(candidates)
        else:
            decided = _identify_all(candidates, identifier, config, stats)
        if services.fingerprinter.api_error:
            ui.warn(f"AcoustID: {services.fingerprinter.api_error}")
            if not services.fingerprinter.enabled:
                ui.warn(
                    "Нужен ключ приложения с https://acoustid.org/new-application, "
                    "а не ключ пользователя из профиля. Фингерпринт отключён."
                )
        dead = set(services.http.dead_hosts)
        if ARCHIVE_HOST in dead:
            dead.discard(ARCHIVE_HOST)
            ui.warn(ARCHIVE_UNAVAILABLE)
        if dead:
            ui.warn("Не отвечали и были пропущены: " + ", ".join(sorted(dead)))

        plans = _plan_all(decided, planner, config, stats, choices, identifier)
        if choices.applied:
            ui.info(
                f"Применено запомненных решений: [bold]{choices.applied}[/bold] "
                "(сбросить: --forget-choices)"
            )

        ui.show_plan_preview(plans, dry_run=config.dry_run)
        print_problems(plans, unreadable, skip_unmatched=config.rename_only)

        touched = sum(
            1
            for plan in plans
            for tp in plan.track_plans
            if tp.moves or tp.changes or tp.needs_art
        )

        if touched == 0:
            ui.success("Менять нечего")
        elif not config.dry_run and not config.assume_yes and not ui.confirm_apply(touched):
            ui.warn("Отменено пользователем")
            return 0
        else:
            # Один и тот же код проходит план и в боевом режиме, и в
            # предварительном: иначе счётчики просмотра расходились бы
            # с тем, что произойдёт на самом деле.
            journal_path = journal.start(root) if not config.dry_run else None
            applier = Applier(root, config, journal, services.covers, stats)
            label = "Применяю" if not config.dry_run else "Считаю изменения"
            with ui.progress_bar(label) as progress:
                task = progress.add_task(label, total=len(plans))
                for plan in plans:
                    applier.apply(plan)
                    progress.advance(task)
            removed = applier.cleanup_empty_dirs()
            journal.close()
            if removed:
                ui.info(f"Удалено пустых папок: {removed}")
            if journal_path:
                ui.info(f"Журнал отката: [bold]{journal_path}[/bold]")

        stats.scanned = len(tracks) + len(unreadable)
        stats.unreadable = len(unreadable)
        print_summary(stats, config.dry_run)

        report_path = _report_path(config)
        payload = build_report(root, plans, unreadable, stats, config.dry_run)
        write_report(report_path, payload)
        ui.info(f"Подробный отчёт: [bold]{report_path}[/bold]")
        return 0
    except KeyboardInterrupt:
        journal.close()
        ui.warn("\nПрервано. Уже выполненные операции записаны в журнал.")
        return 130
    finally:
        journal.close()
        services.close()


# --- Стадии ---------------------------------------------------------------


def _scan(root: Path, config: Config, stats: RunStats):
    with ui.progress_bar("Читаю файлы") as progress:
        task = progress.add_task("Читаю файлы", total=None)

        def on_progress(index: int, path: Path) -> None:
            progress.update(task, completed=index, total=None, description=f"Читаю {path.name}")

        tracks, unreadable = scan_library(root, config, on_progress)
    ui.info(f"Прочитано файлов: [bold]{len(tracks)}[/bold], с ошибками: {len(unreadable)}")
    return tracks, unreadable


def _identify_all(candidates, identifier: Identifier, config: Config, stats: RunStats):
    """Опознаёт все группы и раскладывает их по статусам."""
    decided: list[tuple] = []

    with ui.progress_bar("Ищу в MusicBrainz") as progress:
        task = progress.add_task("Ищу в MusicBrainz", total=len(candidates))
        for candidate in candidates:
            try:
                ranked = identifier.identify(candidate)
            except Exception as exc:  # noqa: BLE001
                log.warning("опознание группы %s не удалось: %s", candidate.source_dir, exc)
                decided.append((candidate, None, [], "error", str(exc)))
                stats.errors += 1
                progress.advance(task)
                continue

            status, best, reason = classify(ranked, config.matching, config.assume_yes)
            if status == "auto":
                stats.auto_matched += 1
            elif status in ("skipped", "unsorted"):
                stats.unsorted += 1

            decided.append((candidate, best, ranked, status, reason))
            progress.advance(task)

    return decided


def _plan_all(
    decided,
    planner: Planner,
    config: Config,
    stats: RunStats,
    choices: Optional[ChoiceStore] = None,
    identifier: Optional[Identifier] = None,
) -> list[AlbumPlan]:
    plans: list[AlbumPlan] = []
    pending_questions = []

    for candidate, best, ranked, status, reason in decided:
        if status == "ask":
            pending_questions.append((candidate, ranked))
            continue
        plan = planner.plan(candidate, best, status, alternatives=ranked[:5])
        if reason:
            plan.reason = reason
        plans.append(plan)

    aborted = False
    for candidate, ranked in pending_questions:
        if aborted:
            plan = planner.plan(candidate, None, "skipped", alternatives=ranked[:5])
            plan.reason = "выбор прерван пользователем"
            plans.append(plan)
            continue

        remembered = _remembered_choice(candidate, ranked, choices, identifier, config)
        if remembered is not None:
            match, was_skip = remembered
            choices.applied += 1
            if was_skip:
                plan = planner.plan(candidate, None, "skipped", alternatives=ranked[:5])
                plan.reason = "пропущено ранее, решение запомнено"
            else:
                plan = planner.plan(candidate, match, "chosen", alternatives=ranked[:5])
                plan.reason = "выбрано в прошлый раз"
                stats.manually_matched += 1
            plans.append(plan)
            continue

        answer = ui.choose_release(candidate, ranked)
        if answer == ui.ABORT:
            aborted = True
            plan = planner.plan(candidate, None, "skipped", alternatives=ranked[:5])
            plan.reason = "выбор прерван пользователем"
        elif answer == ui.SKIP:
            plan = planner.plan(candidate, None, "skipped", alternatives=ranked[:5])
            plan.reason = "пропущено пользователем"
            if choices is not None:
                choices.remember(candidate, None)
        else:
            plan = planner.plan(candidate, answer, "chosen", alternatives=ranked[:5])
            stats.manually_matched += 1
            if choices is not None:
                choices.remember(candidate, answer)
        plans.append(plan)

    if choices is not None:
        choices.save()
    return plans


def _remembered_choice(
    candidate,
    ranked: list,
    choices: Optional[ChoiceStore],
    identifier: Optional[Identifier],
    config: Config,
):
    """Ранее сохранённое решение по группе, если оно есть.

    Возвращает пару (релиз, это_пропуск) или None, если спрашивать надо.
    """
    return remembered_choice(candidate, ranked, choices, identifier)


# --- Вспомогательное ------------------------------------------------------


def _report_capabilities(config: Config, services: Services) -> None:
    if config.rename_only:
        ui.info(
            "Режим [bold]только имена[/bold]: сеть не используется, теги и обложки не трогаются"
        )
        return
    fingerprinter = services.fingerprinter if config.use_fingerprint else None
    for problem in capability_problems(config, services.lastfm.enabled, fingerprinter):
        ui.warn(problem.message)
        if problem.fatal:
            raise SystemExit("--fingerprint-only без работающего AcoustID выполнить нечем")
    if config.fingerprint_only:
        ui.info(
            "Режим [bold]только отпечаток[/bold]: теги и имена файлов в поиске не участвуют"
        )


def _report_path(config: Config) -> Path:
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    return config.work_dir / "reports" / f"report-{stamp}.json"


def setup(config: Config) -> int:
    """Проверка окружения и установка fpcalc."""
    stats = RunStats()
    services = Services(config, stats)
    try:
        creds = config.credentials
        ui.info("[bold]Учётные данные[/bold]")
        ui.info(f"  Last.fm API key:    {'есть' if creds.has_lastfm else 'нет'}")
        ui.info(f"  AcoustID API key:   {'есть' if creds.has_acoustid else 'нет'}")
        ui.info(
            "  MusicBrainz OAuth:  "
            f"{'есть' if creds.mb_client_id else 'нет'} (для чтения не требуется)"
        )

        fingerprinter = services.fingerprinter
        found = fingerprinter.find_fpcalc()
        if found:
            ui.success(f"fpcalc найден: {found}")
        else:
            url = fingerprinter.download_url()
            ui.warn("fpcalc не найден. Он нужен для акустического фингерпринта.")
            if url and ui_confirm(f"Скачать fpcalc с {url}?"):
                installed = fingerprinter.install_fpcalc(services.http)
                if installed:
                    ui.success(f"fpcalc установлен: {installed}")
                else:
                    ui.error("Установка не удалась, скачайте вручную с acoustid.org")

        if not creds.has_acoustid:
            ui.warn(
                "Без ACOUSTID_API_KEY фингерпринт работать не будет. "
                "Бесплатный ключ: https://acoustid.org/new-application"
            )
        ui.info(f"Конфигурация: [bold]{config.config_path}[/bold]")
        return 0
    finally:
        services.close()


def ui_confirm(question: str) -> bool:
    from rich.prompt import Confirm

    return Confirm.ask(question, default=True)
