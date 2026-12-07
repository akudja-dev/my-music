"""Опознание группы файлов: запросы к провайдерам и выбор релиза."""

from __future__ import annotations

import logging
from typing import Any, Optional

from .config import Config
from .fingerprint import Fingerprinter
from .matching import local_title, rank_by_fingerprint, rank_releases, similarity
from .models import AlbumCandidate, MBTrack, ReleaseMatch, RunStats, Track
from .naming import parse_filename
from .providers.lastfm import LastFmClient
from .providers.musicbrainz import MusicBrainzClient, credit_name, is_various_name

log = logging.getLogger("musictidy.identify")

# Сколько релизов вытягиваем целиком на одну группу: каждый запрос
# к MusicBrainz стоит секунду.
MAX_FULL_FETCH = 5
MAX_FINGERPRINT_TRACKS = 4

# В режиме только по отпечатку кандидаты уже отранжированы по данным
# MusicBrainz и очищены от повторных изданий одного альбома. Второй нужен
# на случай, если в первом записи почему-то не окажется, третий уже нет:
# полная загрузка релиза самый дорогой запрос в прогоне.
MAX_FINGERPRINT_FETCH = 2
# Сколько записей группы разрешено доспрашивать в MusicBrainz, когда
# AcoustID не дал ни одного релиза, общего хотя бы для двух файлов.
MAX_RECORDING_LOOKUPS = 3
# Разброс score, внутри которого записи AcoustID считаются равными.
_SCORE_TIE = 0.001
# Насколько запись без издания уступает настоящему релизу при равной
# уверенности отпечатка.
_STANDALONE_HANDICAP = 0.01


class Identifier:
    """Ищет подходящий релиз для альбом-кандидата."""

    def __init__(
        self,
        mb: MusicBrainzClient,
        lastfm: Optional[LastFmClient],
        fingerprinter: Optional[Fingerprinter],
        config: Config,
        stats: Optional[RunStats] = None,
    ) -> None:
        self.mb = mb
        self.lastfm = lastfm
        self.fingerprinter = fingerprinter
        self.config = config
        self.stats = stats or RunStats()
        self._release_cache: dict[str, ReleaseMatch] = {}

    # --- Публичный вход ---------------------------------------------------

    def identify(self, candidate: AlbumCandidate) -> list[ReleaseMatch]:
        """Возвращает кандидатов-релизов, отсортированных по убыванию скора."""
        if self.config.fingerprint_only:
            return self._identify_by_fingerprint(candidate)
        if len(candidate.tracks) == 1:
            return self._identify_single(candidate)
        return self._identify_album(candidate)

    # --- Альбом -----------------------------------------------------------

    def _identify_album(self, candidate: AlbumCandidate) -> list[ReleaseMatch]:
        release_ids: list[str] = []

        # Приоритет: MBID уже прописан в тегах.
        for track in candidate.tracks:
            mbid = track.tags.mb_releaseid
            if mbid and mbid not in release_ids:
                release_ids.append(mbid)

        artist = candidate.guessed_artist
        album = candidate.guessed_album
        if not album:
            album = self._album_from_filenames(candidate)

        raw_results = self.mb.search_releases(
            artist, album, track_count=len(candidate.tracks), limit=self.config.matching.max_candidates
        )
        release_ids.extend(self._prefilter(raw_results, len(candidate.tracks)))

        matches = self._fetch_releases(release_ids[:MAX_FULL_FETCH])
        ranked = rank_releases(candidate, matches, self.config.matching)

        best = ranked[0].score if ranked else 0.0
        if best < self.config.matching.auto_accept:
            extra = self._fingerprint_release_ids(candidate)
            fresh = [rid for rid in extra if rid not in release_ids]
            if fresh:
                release_ids.extend(fresh)
                matches.extend(self._fetch_releases(fresh[:MAX_FULL_FETCH]))
                ranked = rank_releases(candidate, matches, self.config.matching)

        if not ranked and self.lastfm and self.lastfm.enabled:
            ranked = self._lastfm_album_fallback(candidate)

        return ranked

    def _prefilter(self, raw_results: list[dict[str, Any]], local_count: int) -> list[str]:
        """Отбирает id релизов, которые стоит вытянуть целиком."""
        scored: list[tuple[float, str]] = []
        for raw in raw_results:
            release_id = raw.get("id")
            if not release_id:
                continue
            search_score = float(raw.get("score") or 0) / 100.0
            declared = raw.get("track-count")
            if not declared:
                declared = sum(int(m.get("track-count") or 0) for m in raw.get("media") or [])
            if declared:
                closeness = 1.0 - min(1.0, abs(int(declared) - local_count) / max(local_count, 1))
            else:
                closeness = 0.5
            status_bonus = 0.1 if (raw.get("status") or "").lower() == "official" else 0.0
            scored.append((search_score * 0.6 + closeness * 0.4 + status_bonus, release_id))
        scored.sort(reverse=True)
        return [release_id for _, release_id in scored]

    # --- Одиночный трек ---------------------------------------------------

    def _identify_single(self, candidate: AlbumCandidate) -> list[ReleaseMatch]:
        track = candidate.tracks[0]
        release_ids: list[str] = []
        if track.tags.mb_releaseid:
            release_ids.append(track.tags.mb_releaseid)

        artist = track.tags.artist or candidate.guessed_artist
        title = local_title(track)
        if not artist or not title:
            parsed = parse_filename(track.path.name)
            artist = artist or parsed.get("artist")
            title = title or parsed.get("title")

        if title:
            recordings = self.mb.search_recordings(
                artist, title, duration=track.duration or None, limit=25
            )
            ordered = self._rank_recordings(recordings, track)
            # Поисковая выдача перечисляет у записи лишь часть релизов,
            # поэтому у лучших кандидатов запрашиваем полный список.
            enriched: list[dict[str, Any]] = []
            for recording in ordered[:2]:
                full = self.mb.get_recording(recording["id"]) if recording.get("id") else None
                if full and full.get("releases"):
                    merged = dict(recording)
                    merged["releases"] = full["releases"]
                    enriched.append(merged)
                else:
                    enriched.append(recording)
            enriched.extend(ordered[2:6])
            release_ids.extend(self._releases_from_recordings(enriched, track))

        if not release_ids and self.lastfm and self.lastfm.enabled and title:
            query = " ".join(part for part in (artist, title) if part)
            for found in self.lastfm.search_track(query, limit=3):
                recordings = self.mb.search_recordings(
                    found["artist"], found["title"], duration=track.duration or None, limit=10
                )
                release_ids.extend(
                    self._releases_from_recordings(self._rank_recordings(recordings, track), track)
                )
                if release_ids:
                    break

        unique = list(dict.fromkeys(release_ids))[:MAX_FULL_FETCH]
        matches = self._fetch_releases(unique)
        ranked = rank_releases(candidate, matches, self.config.matching)

        # Фингерпринт нужен не только когда кандидатов мало, но и когда
        # они плохие: текстовый поиск легко приводит к чужому релизу.
        best = ranked[0].score if ranked else 0.0
        if best < self.config.matching.auto_accept:
            extra = [rid for rid in self._fingerprint_release_ids(candidate) if rid not in unique]
            if extra:
                matches.extend(self._fetch_releases(extra[:MAX_FULL_FETCH]))
                ranked = rank_releases(candidate, matches, self.config.matching)
        return ranked

    @staticmethod
    def _rank_recordings(
        recordings: list[dict[str, Any]], track: Track
    ) -> list[dict[str, Any]]:
        """Упорядочивает записи: текстовый скор у всех одинаковый.

        Решают длительность и признаки каноничности: у настоящей студийной
        записи много изданий, среди них есть официальный альбом.
        """
        wanted_ms = int(track.duration * 1000) if track.duration else None
        scored: list[tuple[float, dict[str, Any]]] = []
        for recording in recordings:
            score = float(recording.get("score") or 0) / 100.0
            length = recording.get("length")
            if wanted_ms and length:
                score += max(0.0, 1.0 - abs(int(length) - wanted_ms) / 15000.0)

            releases = recording.get("releases") or []
            score += min(0.5, len(releases) / 10.0)
            for release in releases:
                group = release.get("release-group") or {}
                if (
                    (release.get("status") or "").lower() == "official"
                    and (group.get("primary-type") or "").lower() == "album"
                    and not (group.get("secondary-types") or [])
                ):
                    score += 0.5
                    break
            scored.append((score, recording))

        scored.sort(key=lambda item: item[0], reverse=True)
        return [recording for _, recording in scored]

    @staticmethod
    def _releases_from_recordings(
        recordings: list[dict[str, Any]], track: Track
    ) -> list[str]:
        """Достаёт id релизов из результатов поиска записей.

        Порядок важен: целиком вытягиваются только первые несколько,
        поэтому сначала идут официальные альбомы, а не бутлеги и бокс-сеты.
        """
        ranked: dict[str, float] = {}
        wanted_ms = int(track.duration * 1000) if track.duration else None
        for recording in recordings:
            recording_score = float(recording.get("score") or 0) / 100.0
            length = recording.get("length")
            if wanted_ms and length:
                # Текстовый скор у всех одинаковый, поэтому решает длительность.
                diff = abs(int(length) - wanted_ms)
                recording_score += max(0.0, 1.0 - diff / 15000.0)
            for release in recording.get("releases") or []:
                release_id = release.get("id")
                if not release_id:
                    continue
                rank = _stub_rank(release, recording_score)
                if rank > ranked.get(release_id, -1e9):
                    ranked[release_id] = rank
        return [rid for rid, _ in sorted(ranked.items(), key=lambda item: item[1], reverse=True)]

    # --- Фингерпринт ------------------------------------------------------

    def _identify_by_fingerprint(self, candidate: AlbumCandidate) -> list[ReleaseMatch]:
        """Опознание только по акустическому отпечатку.

        Текстовый поиск не участвует вообще: теги и имя файла могут
        врать, а отпечаток описывает саму запись. Из ответа AcoustID
        берётся MBID записи, и трек внутри релиза ищется по нему,
        а не по номеру и не по похожести названия.
        """
        recordings = self.lookup_recordings(candidate)
        if not recordings:
            return []

        # AcoustID перечисляет издания, но не оценивает их: оригинальный
        # альбом и сборник для него равны. Порядок задаём по данным
        # MusicBrainz, а число попавших в релиз файлов решает первым.
        coverage = _release_coverage(recordings)
        ordered = self._releases_via_recordings(recordings)
        rank_index = {release_id: pos for pos, release_id in enumerate(ordered)}
        tail = len(ordered)

        if max(coverage.values(), default=0) >= 2:
            release_ids = sorted(
                coverage,
                key=lambda rid: (-coverage[rid], rank_index.get(rid, tail)),
            )
        else:
            release_ids = ordered + [rid for rid in coverage if rid not in rank_index]

        matches = self._fetch_releases(release_ids[:MAX_FINGERPRINT_FETCH])
        ranked = rank_by_fingerprint(candidate, matches, recordings, self.config.matching)

        # Запись без издания это всё равно исполнитель и название, то есть
        # больше, чем ничего. Такой кандидат участвует наравне с релизами
        # и выигрывает, когда единственное издание записи это чужой
        # сборник: синглы исполнителя честнее сборника «разных».
        standalone = _recording_only_match(candidate, recordings)
        if standalone:
            ranked = sorted([standalone] + ranked, key=lambda r: r.score, reverse=True)
        return ranked

    def lookup_recordings(self, candidate: AlbumCandidate) -> dict[int, dict[str, Any]]:
        """Лучшая запись AcoustID для каждого файла группы.

        Ключ словаря это индекс трека в группе: файлы, которых AcoustID
        не знает, в результат не попадают вовсе.
        """
        if not (self.fingerprinter and self.fingerprinter.ready):
            return {}
        min_score = self.config.matching.fingerprint_min_score
        found: dict[int, dict[str, Any]] = {}
        for index, track in enumerate(candidate.tracks):
            results = self.fingerprinter.lookup(track.path, min_score=min_score)
            self.stats.fingerprints = self.fingerprinter.computed
            best = _merge_tied_recordings(results)
            if best:
                found[index] = best
        return found

    def _releases_via_recordings(self, recordings: dict[int, dict[str, Any]]) -> list[str]:
        """Издания записи, отранжированные по данным MusicBrainz."""
        ranked: dict[str, float] = {}
        for _, item in list(recordings.items())[:MAX_RECORDING_LOOKUPS]:
            recording_id = item.get("recording_id")
            if not recording_id:
                continue
            releases = self.mb.releases_by_recording(recording_id)
            if not releases:
                self.stats.network_failures += 1
                continue
            confidence = float(item.get("score") or 0.0)
            artist = item.get("artist")
            # Один альбом лежит в базе десятком изданий. Тянуть их
            # подряд бессмысленно: каждое стоит секунду, а разница
            # между ними для нас нулевая.
            for release in _best_per_group(releases):
                release_id = release.get("id")
                if not release_id:
                    continue
                rank = _stub_rank(release, confidence) + _artist_rank(release, artist)
                if rank > ranked.get(release_id, -1e9):
                    ranked[release_id] = rank
        return [rid for rid, _ in sorted(ranked.items(), key=lambda item: item[1], reverse=True)]

    def _fingerprint_release_ids(self, candidate: AlbumCandidate) -> list[str]:
        if not (self.fingerprinter and self.fingerprinter.ready):
            return []
        found: list[str] = []
        for track in candidate.tracks[:MAX_FINGERPRINT_TRACKS]:
            results = self.fingerprinter.lookup(track.path)
            self.stats.fingerprints = self.fingerprinter.computed
            for item in results[:3]:
                for release_id in item.get("release_ids") or []:
                    if release_id not in found:
                        found.append(release_id)
            if len(found) >= MAX_FULL_FETCH:
                break
        return found

    # --- Last.fm как запасной поиск --------------------------------------

    def _lastfm_album_fallback(self, candidate: AlbumCandidate) -> list[ReleaseMatch]:
        track = candidate.tracks[0]
        title = local_title(track)
        artist = candidate.guessed_artist or track.tags.artist
        if not title:
            return []
        query = " ".join(part for part in (artist, title) if part)
        for found in self.lastfm.search_track(query, limit=3):
            album = self.lastfm.track_album(found["artist"], found["title"])
            if not album:
                continue
            raw = self.mb.search_releases(
                album["artist"], album["album"], track_count=len(candidate.tracks), limit=5
            )
            ids = self._prefilter(raw, len(candidate.tracks))[:3]
            matches = self._fetch_releases(ids)
            if matches:
                return rank_releases(candidate, matches, self.config.matching)
        return []

    def fetch_release(
        self, release_id: str, candidate: AlbumCandidate
    ) -> Optional[ReleaseMatch]:
        """Тянет конкретный релиз и считает его скор под эту группу.

        Нужно для запомненного ручного выбора: он мог не попасть
        в выдачу текущего прогона.
        """
        matches = self._fetch_releases([release_id])
        if not matches:
            return None
        ranked = rank_releases(candidate, matches, self.config.matching)
        return ranked[0] if ranked else None

    # --- Загрузка релизов -------------------------------------------------

    def _fetch_releases(self, release_ids: list[str]) -> list[ReleaseMatch]:
        matches: list[ReleaseMatch] = []
        for release_id in dict.fromkeys(release_ids):
            cached = self._release_cache.get(release_id)
            if cached is not None:
                matches.append(_clone(cached))
                continue
            raw = self.mb.get_release(release_id)
            if not raw:
                self.stats.network_failures += 1
                continue
            parsed = self.mb.parse_release(raw)
            self._release_cache[release_id] = parsed
            matches.append(_clone(parsed))
        return matches

    @staticmethod
    def _album_from_filenames(candidate: AlbumCandidate) -> Optional[str]:
        """Название альбома из имени папки, если тега нет."""
        name = candidate.source_dir.name
        return name if name and len(name) > 2 else None


def _merge_tied_recordings(results: list[dict[str, Any]]) -> Optional[dict[str, Any]]:
    """Сводит записи с одинаковым score в одну.

    AcoustID отдаёт все записи MusicBrainz, чей отпечаток совпал, и у
    них один и тот же score. Первая в списке произвольна: у Moby это
    оказалась правка с чиллаут-сборника, а не альбомная версия. За
    каноничную берём запись с наибольшим числом изданий, но искать
    трек в релизе разрешаем по любому из совпавших MBID.
    """
    if not results:
        return None
    top = max(float(item.get("score") or 0.0) for item in results)
    tied = [
        item
        for item in results
        if float(item.get("score") or 0.0) >= top - _SCORE_TIE
        and item.get("recording_id")
    ]
    if not tied:
        return None

    primary = max(tied, key=lambda item: len(item.get("release_ids") or []))
    recording_ids: list[str] = []
    release_ids: list[str] = []
    for item in tied:
        recording_id = item.get("recording_id")
        if recording_id and recording_id not in recording_ids:
            recording_ids.append(recording_id)
        for release_id in item.get("release_ids") or []:
            if release_id not in release_ids:
                release_ids.append(release_id)

    merged = dict(primary)
    merged["recording_ids"] = recording_ids
    merged["release_ids"] = release_ids
    merged["score"] = top
    return merged


def _best_per_group(releases: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """По одному изданию на релиз-группу: самое раннее официальное."""
    best: dict[str, dict[str, Any]] = {}
    order: list[str] = []
    for release in releases:
        group = (release.get("release-group") or {}).get("id") or release.get("id") or ""
        current = best.get(group)
        if current is None:
            best[group] = release
            order.append(group)
            continue
        if _edition_rank(release) > _edition_rank(current):
            best[group] = release
    return [best[group] for group in order]


def _edition_rank(release: dict[str, Any]) -> tuple[int, int, int]:
    """Официальное издание лучше прочих, раннее лучше позднего.

    Число дисков решает последним: у переиздания с бонус-диском тот же
    год, что и у оригинала, а номера треков в нём уже двухчастные.
    """
    official = 1 if (release.get("status") or "").lower() == "official" else 0
    date = release.get("date") or ""
    year = int(date[:4]) if len(date) >= 4 and date[:4].isdigit() else 9999
    discs = len(release.get("media") or []) or 1
    return official, -year, -discs


def _artist_rank(release: dict[str, Any], artist: Optional[str]) -> float:
    """Насколько издание принадлежит тому же исполнителю, что и запись.

    Сборник «разных исполнителей» содержит ту же запись, что и
    оригинальный альбом, и по остальным признакам от него не отличается.
    """
    if not artist:
        return 0.0
    credit = credit_name(release.get("artist-credit"))
    if not credit:
        return 0.0
    if is_various_name(credit) and not is_various_name(artist):
        return -2.5
    return 2.0 * similarity(artist, credit)


def _dominant_artist_count(recordings: dict[int, dict[str, Any]]) -> int:
    """Сколько файлов группы AcoustID приписал одному и тому же исполнителю."""
    from .grouping import normalize_key

    counts: dict[str, int] = {}
    for item in recordings.values():
        key = normalize_key(item.get("artist"))
        if not key:
            continue
        counts[key] = counts.get(key, 0) + 1
    return max(counts.values(), default=0)


def _release_coverage(recordings: dict[int, dict[str, Any]]) -> dict[str, int]:
    """Сколько файлов группы AcoustID отнёс к каждому релизу."""
    counts: dict[str, int] = {}
    for item in recordings.values():
        for release_id in dict.fromkeys(item.get("release_ids") or []):
            counts[release_id] = counts.get(release_id, 0) + 1
    return counts


def _recording_only_match(
    candidate: AlbumCandidate, recordings: dict[int, dict[str, Any]]
) -> Optional[ReleaseMatch]:
    """Псевдорелиз из одного трека: известны запись и исполнитель, альбом нет.

    Планировщик отличает его по пустому release_id и раскладывает такие
    файлы по шаблону loose_dir, то есть в синглы исполнителя.
    """
    if len(candidate.tracks) != 1:
        return None
    item = recordings.get(0)
    if not item or not item.get("title"):
        return None

    confidence = float(item.get("score") or 0.0)
    mb_track = MBTrack(
        position=0,
        disc=1,
        title=item["title"],
        length_ms=None,
        recording_id=item.get("recording_id"),
        artist=item.get("artist"),
        artist_id=item.get("artist_id"),
    )
    return ReleaseMatch(
        release_id="",
        releasegroup_id=None,
        title="",
        artist=item.get("artist") or "",
        artist_id=item.get("artist_id"),
        date=None,
        country=None,
        status=None,
        track_count=0,
        tracks=[mb_track],
        # Чуть ниже чистой уверенности AcoustID: при прочих равных
        # настоящее издание с альбомом и годом полезнее голой записи.
        score=round(max(0.0, confidence - _STANDALONE_HANDICAP), 4),
        breakdown={"coverage": 1.0, "acoustid": round(confidence, 4), "bonus": 0.0},
        mapping={0: 0},
        source="acoustid",
    )


def split_by_fingerprint(
    candidates: list[AlbumCandidate],
    identifier: "Identifier",
) -> list[AlbumCandidate]:
    """Разбивает группы, файлы которых по отпечатку не с одного релиза.

    Папка скачанных синглов выглядит как альбом только потому, что
    лежит в одной директории. Искать её целиком бессмысленно: общего
    релиза нет, и вся группа ушла бы в неопознанные.
    """
    result: list[AlbumCandidate] = []
    for candidate in candidates:
        if candidate.size < 2:
            result.append(candidate)
            continue

        recordings = identifier.lookup_recordings(candidate)
        # Общий релиз сам по себе ничего не доказывает: хиты разных лет
        # сходятся на сборниках десятками. Альбом это ещё и один
        # исполнитель у большинства файлов.
        needed = max(2, (candidate.size + 1) // 2)
        shared = max(_release_coverage(recordings).values(), default=0) >= needed
        if shared and _dominant_artist_count(recordings) >= needed:
            result.append(candidate)
            continue

        for index, track in enumerate(candidate.tracks):
            item = recordings.get(index) or {}
            result.append(
                AlbumCandidate(
                    key=f"{candidate.key}::fp{index}",
                    tracks=[track],
                    source_dir=candidate.source_dir,
                    guessed_artist=item.get("artist"),
                    guessed_album=None,
                    from_tags=False,
                )
            )
    return result


_PRIMARY_TYPE_RANK = {"album": 2.0, "ep": 1.5, "single": 1.0, "other": -1.0, "broadcast": -1.5}


def _stub_rank(release: dict[str, Any], recording_score: float) -> float:
    """Оценка релиза по данным поисковой выдачи, без отдельного запроса."""
    rank = recording_score
    status = (release.get("status") or "").lower()
    if status == "official":
        rank += 3.0
    elif status == "bootleg":
        rank -= 2.0

    group = release.get("release-group") or {}
    rank += _PRIMARY_TYPE_RANK.get((group.get("primary-type") or "").lower(), 0.0)
    secondary = [s.lower() for s in group.get("secondary-types") or []]
    if secondary:
        # Живьём, сборник, саундтрек: трек оттуда почти никогда не оригинал.
        rank -= 1.5

    count = release.get("track-count")
    if not count:
        count = sum(int(m.get("track-count") or 0) for m in release.get("media") or [])
    if count:
        # Оригинальный альбом обычно короче сборника и бокс-сета.
        rank += 1.0 - min(2.0, int(count) / 20.0)

    date = release.get("date") or group.get("first-release-date") or ""
    if len(date) >= 4 and date[:4].isdigit():
        # Раннее издание вероятнее оригинальное.
        rank += max(0.0, (2030 - int(date[:4])) / 100.0)
    return rank


def _clone(match: ReleaseMatch) -> ReleaseMatch:
    """Копия релиза: скор и маппинг считаются под конкретную группу."""
    import dataclasses

    return dataclasses.replace(match, score=0.0, breakdown={}, mapping={})
