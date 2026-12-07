"""Решения по группам, общие для CLI и GUI.

Пороги уверенности, запомненный ручной выбор и проверка готовности
окружения. Модуль не печатает и не спрашивает: это делает интерфейс.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional, Protocol

from .choices import ChoiceStore
from .config import Config, MatchingConfig
from .models import AlbumCandidate, ReleaseMatch


@dataclass
class Problem:
    """Что мешает работе. fatal: выбранный режим без этого невозможен."""

    code: str
    message: str
    fatal: bool = False


class ReleaseFetcher(Protocol):
    def fetch_release(
        self, release_id: str, candidate: AlbumCandidate
    ) -> Optional[ReleaseMatch]: ...


def classify(
    ranked: list[ReleaseMatch], matching: MatchingConfig, assume_yes: bool
) -> tuple[str, Optional[ReleaseMatch], Optional[str]]:
    """Статус группы по лучшему скору.

    Возвращает (статус, лучший релиз, причина). Лучший релиз есть только
    у auto и ask: у остальных применять нечего.
    """
    best = ranked[0] if ranked else None
    if best and best.score >= matching.auto_accept:
        return "auto", best, None
    if best and best.score >= matching.ask_below:
        if assume_yes:
            # --yes снимает вопросы, но не превращает спорное совпадение
            # в надёжное: раньше он применял всё выше ask_below и
            # переписывал теги наугад.
            return (
                "skipped",
                None,
                f"скор {best.score:.2f} ниже auto_accept={matching.auto_accept:.2f}, "
                "с --yes спорные группы не применяются",
            )
        return "ask", best, None
    reason = "нет релиза с достаточным скором" if best else "релиз не найден"
    return "unsorted", None, reason


def remembered_choice(
    candidate: AlbumCandidate,
    ranked: list[ReleaseMatch],
    choices: Optional[ChoiceStore],
    fetcher: Optional[ReleaseFetcher],
) -> Optional[tuple[Optional[ReleaseMatch], bool]]:
    """Ранее сохранённое решение по группе, если оно есть.

    Возвращает пару (релиз, это_пропуск) или None, если спрашивать надо.
    """
    if choices is None:
        return None
    if choices.is_skipped(candidate):
        return None, True

    release_id = choices.release_id(candidate)
    if not release_id:
        return None

    for match in ranked:
        if match.release_id == release_id:
            return match, False

    # Релиз мог выпасть из выдачи: ранжирование меняется от прогона
    # к прогону. Тянем его напрямую, иначе выбор пропал бы зря.
    if fetcher:
        fetched = fetcher.fetch_release(release_id, candidate)
        if fetched:
            return fetched, False
    return None


def capability_problems(
    config: Config, lastfm_enabled: bool, fingerprinter: Optional[Any]
) -> list[Problem]:
    """Чего не хватает для выбранного режима."""
    if config.rename_only:
        return []
    problems: list[Problem] = []
    if config.use_lastfm and not lastfm_enabled:
        problems.append(
            Problem(
                "no_lastfm_key",
                "LASTFM_API_KEY не задан: жанры из Last.fm подтягиваться не будут",
            )
        )
    if config.use_fingerprint and fingerprinter is not None:
        reason = fingerprinter.missing_reason()
        if reason:
            # Без отпечатка режим «только отпечаток» не имеет запасного пути:
            # молча свалиться в текстовый поиск значит сделать ровно то,
            # от чего он и защищает.
            problems.append(
                Problem(
                    "fingerprint_unavailable",
                    f"Фингерпринт недоступен: {reason}",
                    fatal=config.fingerprint_only,
                )
            )
    return problems
