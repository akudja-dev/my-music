"""Пошаговый прогон без консоли.

CLI печатает прогресс и задаёт вопросы сам, GUI показывает то же в окне.
Здесь стадии прогона собраны в виде, удобном любому интерфейсу: события
идут через колбэк, отмена через threading.Event, а спорные группы
возвращаются вызывающему вместо вопроса в консоли.
"""

from __future__ import annotations

import copy
import logging
import os
import re
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Iterable, Iterator, Optional, Union

from .apply import APPLICABLE, Applier
from .cache import ResponseCache
from .choices import ChoiceStore, choice_key
from .config import Config
from .covers import CoverService
from .decisions import Problem, capability_problems, classify, remembered_choice
from .fingerprint import Fingerprinter
from .grouping import group_tracks
from .identify import Identifier, split_by_fingerprint
from .journal import Journal, list_journals
from .journal import undo as undo_journal
from .models import AlbumCandidate, AlbumPlan, ReleaseMatch, RunStats, Track, TrackPlan
from .naming import build_target
from .net import HttpClient
from .planner import Planner
from .providers.coverart import ARCHIVE_HOST, ARCHIVE_UNAVAILABLE, CoverArtArchiveClient
from .providers.deezer import DeezerClient
from .providers.itunes import ITunesClient
from .providers.lastfm import LastFmClient
from .providers.musicbrainz import MusicBrainzClient
from .scan import iter_audio_files, read_tracks

log = logging.getLogger("musictidy.engine")

# Больше пяти вариантов человек всё равно не сравнит.
ALTERNATIVES = 5

_MBID_RE = re.compile(
    r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.IGNORECASE
)


class Cancelled(Exception):
    """Прогон отменён вызывающим."""


@dataclass
class Event:
    """Событие прогона.

    kind: stage (началась стадия), progress (шаг внутри стадии),
    warning (предупреждение), group (группа разобрана).
    """

    kind: str
    stage: Optional[str] = None
    current: int = 0
    total: Optional[int] = None
    message: str = ""
    # Код предупреждения, по которому программа-оболочка узнаёт его и
    # пишет своими словами. Пусто у предупреждений без особого смысла.
    code: str = ""
    group: Optional["GroupResult"] = None


@dataclass
class ScanResult:
    tracks: list[Track]
    unreadable: list[Track]


@dataclass
class GroupResult:
    """Разобранная группа: статус, альтернативы и план, если решение есть."""

    group_id: str
    candidate: AlbumCandidate
    status: str  # auto | ask | chosen | accepted | unsorted | error | skipped
    reason: Optional[str] = None
    alternatives: list[ReleaseMatch] = field(default_factory=list)
    plan: Optional[AlbumPlan] = None

    @property
    def match(self) -> Optional[ReleaseMatch]:
        return self.plan.match if self.plan else None

    @property
    def applicable(self) -> bool:
        """Есть ли что записывать на диск."""
        if self.plan is None:
            return False
        return self.plan.status in APPLICABLE or bool(self.plan.track_plans)


@dataclass
class ApplyResult:
    journal: Optional[Path]
    stats: RunStats
    removed_dirs: int = 0
    applied_groups: list[str] = field(default_factory=list)
    missing: list[str] = field(default_factory=list)
    cancelled: bool = False


@dataclass
class Prediction:
    """Прогноз для ещё не скачанного: куда ляжет и с какими тегами."""

    status: str
    match: Optional[ReleaseMatch]
    alternatives: list[ReleaseMatch]
    plan: Optional[AlbumPlan]


EventSink = Callable[[Event], None]


class Clients:
    """Сетевые клиенты, общие для всех прогонов процесса.

    Ограничитель MusicBrainz живёт в клиенте, поэтому один экземпляр
    на процесс означает один лимит на все одновременные операции.
    """

    def __init__(self, config: Config, dead_host_ttl: Optional[float] = None) -> None:
        work = Path(config.work_dir)
        work.mkdir(parents=True, exist_ok=True)
        self.cache = ResponseCache(work / "cache.sqlite", config.network.cache_days)
        self.http = HttpClient(
            user_agent=config.user_agent,
            cache=self.cache,
            timeout=config.network.timeout,
            retries=config.network.retries,
            dead_host_ttl=dead_host_ttl,
        )
        self.mb = MusicBrainzClient(self.http)
        self.lastfm = LastFmClient(self.http, config.credentials.lastfm_api_key)
        self.caa = CoverArtArchiveClient(self.http)
        self.deezer = DeezerClient(self.http)
        self.itunes = ITunesClient(self.http)

    def set_lastfm_key(self, key: str) -> None:
        self.lastfm = LastFmClient(self.http, key)

    def close(self) -> None:
        self.http.close()
        self.cache.close()


class Engine:
    """Один прогон: сканирование, разбор, решения, запись."""

    def __init__(
        self,
        config: Config,
        clients: Optional[Clients] = None,
        on_event: Optional[EventSink] = None,
        cancel: Optional[threading.Event] = None,
        choices: Optional[ChoiceStore] = None,
    ) -> None:
        self.config = config
        self._own_clients = clients is None
        self.clients = clients or Clients(config)
        self.on_event = on_event
        self.cancel = cancel or threading.Event()
        self.stats = RunStats()
        # Отпечатки живут один прогон: ошибка AcoustID выключает их только
        # до конца этого прогона, а не до перезапуска процесса.
        self.fingerprinter = Fingerprinter(
            api_key=config.credentials.acoustid_api_key,
            bin_dir=Path(config.bin_dir),
            enabled=config.use_fingerprint,
        )
        self.covers = CoverService(
            self.clients.http, self.clients.caa, self.clients.deezer, config, self.stats,
            itunes=self.clients.itunes,
        )
        self.lastfm = self.clients.lastfm if config.use_lastfm else None
        self.identifier = Identifier(
            self.clients.mb, self.lastfm, self.fingerprinter, config, self.stats
        )
        self.choices = (
            choices
            if choices is not None
            else ChoiceStore(
                Path(config.work_dir) / "choices.json", enabled=config.remember_choices
            )
        )
        self._planners: dict[str, Planner] = {}
        self._taken: dict[str, set[str]] = {}

    # --- Жизненный цикл ---------------------------------------------------

    def close(self) -> None:
        self.choices.save()
        if self._own_clients:
            self.clients.close()

    def __enter__(self) -> "Engine":
        return self

    def __exit__(self, *exc_info) -> None:
        self.close()

    # --- Готовность -------------------------------------------------------

    def check(self) -> list[Problem]:
        """Чего не хватает для выбранного режима."""
        fingerprinter = self.fingerprinter if self.config.use_fingerprint else None
        lastfm_enabled = bool(self.clients.lastfm and self.clients.lastfm.enabled)
        return capability_problems(self.config, lastfm_enabled, fingerprinter)

    # --- Сканирование -----------------------------------------------------

    def scan(
        self, root: Optional[Path] = None, files: Optional[Iterable[Path]] = None
    ) -> ScanResult:
        """Читает файлы папки или явного списка."""
        if (root is None) == (files is None):
            raise ValueError("нужен ровно один источник: root или files")
        if root is not None:
            paths = list(iter_audio_files(Path(root), self.config))
        else:
            paths = [Path(p) for p in files]
        total = len(paths)
        self._emit(Event("stage", stage="scan", total=total))

        def progress(index: int, path: Path) -> None:
            self._emit(
                Event("progress", stage="scan", current=index, total=total, message=path.name)
            )

        tracks, unreadable = read_tracks(paths, self.config, progress)
        self._check_cancel()
        self.stats.scanned = len(tracks) + len(unreadable)
        self.stats.unreadable = len(unreadable)
        return ScanResult(tracks=tracks, unreadable=unreadable)

    # --- Разбор -----------------------------------------------------------

    def analyze(self, scan: ScanResult, library_root: Path) -> Iterator[GroupResult]:
        """Группирует и опознаёт. Отдаёт группы по мере готовности."""
        planner = self._planner(library_root)
        candidates = group_tracks(scan.tracks, self.config)
        if self.config.fingerprint_only and not self.config.rename_only:
            self._emit(Event("stage", stage="fingerprint", total=len(candidates)))
            candidates = split_by_fingerprint(candidates, self.identifier)

        total = len(candidates)
        self.stats.groups = total
        self._emit(Event("stage", stage="identify", total=total))
        for index, candidate in enumerate(candidates, start=1):
            self._check_cancel()
            result = self._analyze_one(candidate, planner)
            self._emit(
                Event(
                    "group",
                    stage="identify",
                    current=index,
                    total=total,
                    message=describe(candidate),
                    group=result,
                )
            )
            yield result
        self._report_network()

    def _analyze_one(self, candidate: AlbumCandidate, planner: Planner) -> GroupResult:
        group_id = choice_key(candidate)
        if self.config.rename_only:
            plan = planner.plan(candidate, None, "unsorted")
            plan.reason = "режим только переименования"
            self.stats.unsorted += 1
            return GroupResult(group_id, candidate, "unsorted", plan.reason, [], plan)

        try:
            ranked = self.identifier.identify(candidate)
        except Exception as exc:  # noqa: BLE001
            log.warning("опознание группы %s не удалось: %s", candidate.source_dir, exc)
            self.stats.errors += 1
            plan = planner.plan(candidate, None, "error")
            plan.reason = str(exc)
            return GroupResult(group_id, candidate, "error", plan.reason, [], plan)

        alternatives = ranked[:ALTERNATIVES]
        status, best, reason = classify(ranked, self.config.matching, self.config.assume_yes)
        if status == "ask":
            remembered = remembered_choice(candidate, ranked, self.choices, self.identifier)
            if remembered is None:
                return GroupResult(group_id, candidate, "ask", None, alternatives, None)
            match, was_skip = remembered
            self.choices.applied += 1
            if was_skip:
                status, best, reason = "skipped", None, "пропущено ранее, решение запомнено"
            else:
                status, best, reason = "chosen", match, "выбрано в прошлый раз"
                self.stats.manually_matched += 1
                alternatives = _with_first(alternatives, match)

        if status == "auto":
            self.stats.auto_matched += 1
        elif status in ("skipped", "unsorted"):
            self.stats.unsorted += 1

        plan = planner.plan(candidate, best, status, alternatives=alternatives)
        if reason:
            plan.reason = reason
        return GroupResult(group_id, candidate, status, plan.reason, alternatives, plan)

    # --- Решения ----------------------------------------------------------

    def resolve(
        self,
        group: GroupResult,
        library_root: Path,
        choice: Union[ReleaseMatch, str, None],
        remember: bool = True,
    ) -> GroupResult:
        """Решение по группе: релиз, ID или ссылка MusicBrainz, None для пропуска."""
        candidate = group.candidate
        planner = self._planner(library_root)
        alternatives = list(group.alternatives)

        if choice is None:
            plan = planner.plan(candidate, None, "skipped", alternatives=alternatives)
            plan.reason = "пропущено пользователем"
            if remember:
                self.choices.remember(candidate, None)
                self.choices.save()
            self.stats.unsorted += 1
            return GroupResult(group.group_id, candidate, "skipped", plan.reason, alternatives, plan)

        match = choice if isinstance(choice, ReleaseMatch) else self._fetch_choice(
            choice, candidate, alternatives
        )
        alternatives = _with_first(alternatives, match)
        plan = planner.plan(candidate, match, "chosen", alternatives=alternatives)
        if remember:
            self.choices.remember(candidate, match)
            self.choices.save()
        self.stats.manually_matched += 1
        return GroupResult(group.group_id, candidate, "chosen", None, alternatives, plan)

    def _fetch_choice(
        self, text: str, candidate: AlbumCandidate, alternatives: list[ReleaseMatch]
    ) -> ReleaseMatch:
        release_id = parse_release_id(text)
        if not release_id:
            raise ValueError(f"не похоже на ID или ссылку релиза MusicBrainz: {text}")
        for match in alternatives:
            if match.release_id == release_id:
                return match
        fetched = self.identifier.fetch_release(release_id, candidate)
        if fetched is None:
            raise LookupError(f"релиз {release_id} не найден в MusicBrainz")
        return fetched

    def accept_as_is(self, group: GroupResult, library_root: Path) -> GroupResult:
        """План по собственным тегам файлов: пути по шаблонам, теги не трогаются."""
        planner = self._planner(library_root)
        plan = AlbumPlan(
            candidate=group.candidate,
            match=None,
            status="accepted",
            alternatives=list(group.alternatives),
        )
        plan.reason = "принято по собственным тегам"
        for track in group.candidate.tracks:
            title = (track.tags.title or "").strip()
            artist = (track.tags.artist or track.tags.albumartist or "").strip()
            if not title or not artist:
                raise ValueError(f"у файла {track.path.name} нет исполнителя или названия")
            target = planner.claim_target(
                own_tags_target(Path(library_root), self.config, track), track.path
            )
            plan.track_plans.append(
                TrackPlan(track=track, target_path=target, new_tags=track.tags, changes={})
            )
        return GroupResult(
            group.group_id, group.candidate, "accepted", plan.reason, plan.alternatives, plan
        )

    def tidy_names(self, group: GroupResult, library_root: Path) -> GroupResult:
        """Чистые имена для неопознанной группы. Файлы остаются в своей папке."""
        tidy_config = copy.deepcopy(self.config)
        tidy_config.rename_only = True
        tidy_config.behavior.move_unmatched = False
        planner = Planner(
            Path(library_root), tidy_config, None, None, self.stats,
            taken=self._taken_for(library_root),
        )
        plan = planner.plan(group.candidate, None, group.status)
        plan.reason = group.reason
        return GroupResult(
            group.group_id, group.candidate, group.status, group.reason, group.alternatives, plan
        )

    def predict(self, tracks: list[Track], library_root: Path) -> Prediction:
        """Прогноз для файлов, которых ещё нет: только текстовый поиск."""
        candidates = group_tracks(tracks, self.config)
        if not candidates:
            return Prediction("unsorted", None, [], None)
        candidate = max(candidates, key=lambda c: c.size)
        ranked = self._text_identifier().identify(candidate)
        status, best, _ = classify(ranked, self.config.matching, assume_yes=False)
        if best is None:
            return Prediction(status, None, ranked[:ALTERNATIVES], None)
        planner = Planner(Path(library_root), self.config, self.covers, self.lastfm, self.stats)
        plan = planner.plan(candidate, best, status, alternatives=ranked[:ALTERNATIVES])
        return Prediction(status, best, ranked[:ALTERNATIVES], plan)

    def _text_identifier(self) -> Identifier:
        # У ещё не скачанного файла нет звука: отпечаток считать не из чего.
        text_config = copy.deepcopy(self.config)
        text_config.fingerprint_only = False
        text_config.use_fingerprint = False
        return Identifier(self.clients.mb, self.lastfm, None, text_config, self.stats)

    # --- Запись -----------------------------------------------------------

    def apply(
        self,
        groups: Iterable[GroupResult],
        library_root: Path,
        protect: Iterable[Path] = (),
    ) -> ApplyResult:
        """Записывает планы групп с журналом. Отмена проверяется между группами."""
        root = Path(library_root)
        todo = [group for group in groups if group.applicable]
        journal = Journal(Path(self.config.work_dir), enabled=not self.config.dry_run)
        journal_path = journal.start(root) if not self.config.dry_run else None
        applier = Applier(root, self.config, journal, self.covers, self.stats)
        result = ApplyResult(journal=journal_path, stats=self.stats)
        touched: list[Path] = []
        total = len(todo)
        self._emit(Event("stage", stage="apply", total=total))
        try:
            for index, group in enumerate(todo, start=1):
                if self.cancel.is_set():
                    result.cancelled = True
                    break
                plan = group.plan
                absent = [str(tp.track.path) for tp in plan.track_plans if not tp.track.path.exists()]
                if absent:
                    result.missing.extend(absent)
                    self.stats.errors += 1
                    self._emit(
                        Event("warning", stage="apply",
                              message=f"{describe(group.candidate)}: файлы не найдены ({len(absent)})")
                    )
                    continue
                touched.extend(tp.track.path.parent for tp in plan.track_plans if tp.moves)
                applier.apply(plan)
                result.applied_groups.append(group.group_id)
                self._emit(
                    Event("progress", stage="apply", current=index, total=total,
                          message=describe(group.candidate))
                )
            result.removed_dirs = applier.cleanup_empty_dirs(only=touched, protect=list(protect))
        finally:
            journal.close()
        return result

    # --- Вспомогательное --------------------------------------------------

    def _taken_for(self, library_root: Path) -> set[str]:
        key = os.path.normcase(os.path.abspath(str(library_root)))
        return self._taken.setdefault(key, set())

    def _planner(self, library_root: Path) -> Planner:
        key = os.path.normcase(os.path.abspath(str(library_root)))
        planner = self._planners.get(key)
        if planner is None:
            planner = Planner(
                Path(library_root), self.config, self.covers, self.lastfm, self.stats,
                taken=self._taken_for(library_root),
            )
            self._planners[key] = planner
        return planner

    def _emit(self, event: Event) -> None:
        if not self.on_event:
            return
        try:
            self.on_event(event)
        except Exception:  # noqa: BLE001
            log.exception("обработчик события упал")

    def _check_cancel(self) -> None:
        if self.cancel.is_set():
            raise Cancelled()

    def _report_network(self) -> None:
        if self.fingerprinter.api_error:
            self._emit(Event("warning", message=f"AcoustID: {self.fingerprinter.api_error}"))
        dead = set(self.clients.http.dead_hosts)
        if ARCHIVE_HOST in dead:
            # Не сбой прогона: обложки нашлись в запасных источниках.
            dead.discard(ARCHIVE_HOST)
            self._emit(Event("warning", code="caa_unavailable", message=ARCHIVE_UNAVAILABLE))
        if dead:
            self._emit(
                Event("warning", message="Не отвечали и были пропущены: " + ", ".join(sorted(dead)))
            )


def describe(candidate: AlbumCandidate) -> str:
    """Короткое имя группы для прогресса и предупреждений."""
    artist = candidate.guessed_artist or "исполнитель неизвестен"
    if candidate.guessed_album:
        what = candidate.guessed_album
    elif candidate.size == 1 and candidate.tracks[0].tags.title:
        what = candidate.tracks[0].tags.title
    else:
        what = candidate.source_dir.name
    return f"{artist} - {what}"


def parse_release_id(text: str) -> Optional[str]:
    """ID релиза из голого UUID или ссылки musicbrainz.org/release/<id>."""
    text = (text or "").strip()
    found = _MBID_RE.search(text)
    if not found:
        return None
    mbid = found.group(0).lower()
    if "/" in text and f"/release/{mbid}" not in text.lower():
        # Ссылка на другую сущность: исполнителя, запись, релиз-группу.
        return None
    return mbid


def own_tags_target(root: Path, config: Config, track: Track) -> Path:
    """Путь в библиотеке по собственным тегам файла и шаблонам из конфига."""
    tags = track.tags
    paths = config.paths
    values = {
        "albumartist": tags.albumartist or tags.artist or "Unknown Artist",
        "artist": tags.artist or tags.albumartist or "Unknown Artist",
        "album": tags.album or "",
        "title": tags.title or "Unknown Title",
        "year": tags.year or "",
        "date": tags.date or "",
        "track": tags.tracknumber,
        "disc": tags.discnumber,
        "genre": tags.genre or "",
        "albumtype": tags.albumtype or "",
        "country": tags.country or "",
        "label": tags.label or "",
        "catalognumber": tags.catalognumber or "",
    }
    if tags.album:
        dir_template = paths.album_dir
        if not tags.tracknumber:
            file_template = paths.loose_file
        elif (tags.disctotal or 1) > 1:
            file_template = paths.multidisc_file
        else:
            file_template = paths.track_file
    else:
        dir_template, file_template = paths.loose_dir, paths.loose_file
    return build_target(root, dir_template, file_template, values, track.ext)


def journals(config: Config) -> list[Path]:
    """Журналы прогонов, от старых к новым."""
    return list_journals(Path(config.work_dir))


def undo_run(config: Config, journal: Path, dry_run: bool = False) -> dict[str, int]:
    """Откатывает прогон по журналу. Счётчики: moves, tags, covers, dirs, errors."""
    return undo_journal(Path(journal), Path(config.work_dir), dry_run=dry_run)


def _with_first(alternatives: list[ReleaseMatch], match: ReleaseMatch) -> list[ReleaseMatch]:
    """Список альтернатив, где выбранный релиз стоит первым."""
    rest = [m for m in alternatives if m.release_id != match.release_id]
    return [match] + rest[: ALTERNATIVES - 1]
