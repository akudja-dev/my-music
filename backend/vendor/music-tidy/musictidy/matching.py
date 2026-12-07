"""Скоринг соответствия локальной группы файлов и релиза MusicBrainz.

Модуль намеренно чистый: никакой сети и файловой системы, только
сравнение уже полученных данных. Это делает логику проверяемой тестами.
"""

from __future__ import annotations

import re
from typing import Optional

from rapidfuzz import fuzz

from .config import MatchingConfig
from .models import AlbumCandidate, MBTrack, ReleaseMatch, Track
from .naming import parse_filename

WEIGHTS = {
    "count": 0.25,
    "titles": 0.30,
    "artist": 0.20,
    "duration": 0.15,
    "album": 0.10,
}

# Для одиночного трека число треков релиза ничего не говорит,
# поэтому вес переносится на название и исполнителя.
SINGLE_WEIGHTS = {
    "count": 0.0,
    "titles": 0.45,
    "artist": 0.25,
    "duration": 0.20,
    "album": 0.10,
}

_FEAT_RE = re.compile(
    r"\s*[\(\[]?\s*(?:feat\.?|featuring|ft\.?|with)\s+[^)\]]*[\)\]]?\s*$",
    re.IGNORECASE,
)
_BRACKET_RE = re.compile(r"[\(\[]([^)\]]*)[\)\]]")
_PUNCT_RE = re.compile(r"[^\w\s]", re.UNICODE)
_SPACE_RE = re.compile(r"\s+")

# Ниже этой средней похожести названий позиционное сопоставление
# считается недоказанным и отбрасывается целиком.
MIN_POSITIONAL_TITLES = 0.35

# Штраф изданию «разных исполнителей», когда сама запись принадлежит
# конкретному исполнителю: сборник почти никогда не оригинал.
_VARIOUS_PENALTY = 0.20

_NOISE_WORDS = {
    "remastered", "remaster", "bonus", "track", "version", "album",
    "single", "edit", "mono", "stereo", "deluxe", "explicit",
}


def norm_title(text: Optional[str]) -> str:
    """Нормализует название для сравнения."""
    if not text:
        return ""
    lowered = str(text).casefold()
    lowered = _FEAT_RE.sub("", lowered)
    lowered = _BRACKET_RE.sub(lambda m: " " + m.group(1) + " ", lowered)
    lowered = _PUNCT_RE.sub(" ", lowered)
    words = [w for w in _SPACE_RE.split(lowered) if w and w not in _NOISE_WORDS]
    return " ".join(words).strip()


def similarity(left: Optional[str], right: Optional[str]) -> float:
    """Похожесть двух строк в диапазоне 0..1."""
    a, b = norm_title(left), norm_title(right)
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    return max(fuzz.token_set_ratio(a, b), fuzz.ratio(a, b)) / 100.0


def local_title(track: Track) -> Optional[str]:
    """Название трека из тегов, иначе из имени файла."""
    if track.tags.title and track.tags.title.strip():
        return track.tags.title
    return parse_filename(track.path.name).get("title")


def local_number(track: Track, fallback: int) -> int:
    if track.tags.tracknumber:
        return int(track.tags.tracknumber)
    parsed = parse_filename(track.path.name).get("track")
    return int(parsed) if parsed else fallback


def local_disc(track: Track) -> int:
    from .grouping import disc_from_dir

    if track.tags.discnumber:
        return int(track.tags.discnumber)
    guess = disc_from_dir(track.path.parent)
    return int(guess) if guess else 1


def _duration_close(track: Track, mb_track: MBTrack, tolerance: int) -> Optional[bool]:
    """Совпадают ли длительности. None, если сравнить не с чем."""
    if not track.duration or not mb_track.length_ms:
        return None
    return abs(track.duration - mb_track.length_ms / 1000.0) <= tolerance


def _positional_mapping(candidate: AlbumCandidate, release: ReleaseMatch) -> dict[int, int]:
    """Сопоставление по номерам диска и трека."""
    index: dict[tuple[int, int], int] = {}
    for position, mb_track in enumerate(release.tracks):
        index[(mb_track.disc, mb_track.position)] = position

    mapping: dict[int, int] = {}
    used: set[int] = set()
    for i, track in enumerate(candidate.tracks):
        # Файл без названия совпадает с любым релизом по номеру трека,
        # и позиционный маппинг присвоил бы ему чужое имя без единого
        # подтверждения. Такой трек лучше оставить несопоставленным.
        if not local_title(track):
            continue
        key = (local_disc(track), local_number(track, i + 1))
        target = index.get(key)
        if target is None or target in used:
            continue
        mapping[i] = target
        used.add(target)
    return mapping


def _greedy_mapping(
    candidate: AlbumCandidate, release: ReleaseMatch, tolerance: int
) -> dict[int, int]:
    """Жадное сопоставление по похожести названий и длительности."""
    mapping: dict[int, int] = {}
    used: set[int] = set()
    for i, track in enumerate(candidate.tracks):
        title = local_title(track)
        best_score = -1.0
        best_index = None
        for j, mb_track in enumerate(release.tracks):
            if j in used:
                continue
            score = similarity(title, mb_track.title)
            close = _duration_close(track, mb_track, tolerance)
            if close is True:
                score += 0.15
            elif close is False:
                score -= 0.10
            if score > best_score:
                best_score = score
                best_index = j
        if best_index is not None and best_score > 0.35:
            mapping[i] = best_index
            used.add(best_index)
    return mapping


def _mean_title_similarity(
    candidate: AlbumCandidate, release: ReleaseMatch, mapping: dict[int, int]
) -> float:
    if not mapping:
        return 0.0
    total = 0.0
    for i, j in mapping.items():
        total += similarity(local_title(candidate.tracks[i]), release.tracks[j].title)
    return total / len(mapping)


def build_mapping(
    candidate: AlbumCandidate, release: ReleaseMatch, tolerance: int
) -> dict[int, int]:
    """Выбирает лучшее из двух сопоставлений: позиционного и жадного."""
    if not release.tracks:
        return {}
    positional = _positional_mapping(candidate, release)
    greedy = _greedy_mapping(candidate, release, tolerance)

    # Номера треков совпадают у любых двух релизов одинаковой длины,
    # поэтому позиционное сопоставление само по себе не доказывает
    # ничего. Без хотя бы частичного согласия названий оно раздаёт
    # файлам чужие имена, и лучше не сопоставить вовсе.
    pos_titles = _mean_title_similarity(candidate, release, positional)
    if pos_titles < MIN_POSITIONAL_TITLES:
        positional = {}
        pos_titles = 0.0

    pos_quality = pos_titles * (len(positional) / max(1, len(candidate.tracks)))
    greedy_quality = _mean_title_similarity(candidate, release, greedy) * (
        len(greedy) / max(1, len(candidate.tracks))
    )
    return positional if pos_quality >= greedy_quality else greedy


def score_release(
    candidate: AlbumCandidate,
    release: ReleaseMatch,
    config: MatchingConfig,
) -> float:
    """Считает итоговый скор и записывает его в release."""
    tolerance = int(config.duration_tolerance)
    mapping = build_mapping(candidate, release, tolerance)
    local_count = len(candidate.tracks)
    release_count = release.track_count or len(release.tracks)

    # Совпадение количества треков.
    if release_count <= 0:
        count_score = 0.0
    else:
        diff = abs(release_count - local_count)
        count_score = max(0.0, 1.0 - diff / max(local_count, release_count))

    # Похожесть названий сопоставленных треков, со штрафом за несопоставленные.
    coverage = len(mapping) / local_count if local_count else 0.0
    titles_score = _mean_title_similarity(candidate, release, mapping) * coverage

    # Исполнитель.
    local_artist = candidate.guessed_artist or _dominant_artist(candidate)
    artist_score = similarity(local_artist, release.artist) if local_artist else 0.5

    # Длительности.
    comparisons = [
        _duration_close(candidate.tracks[i], release.tracks[j], tolerance)
        for i, j in mapping.items()
    ]
    usable = [c for c in comparisons if c is not None]
    duration_score = (sum(1 for c in usable if c) / len(usable)) if usable else 0.5

    # Название альбома.
    album_score = (
        similarity(candidate.guessed_album, release.title)
        if candidate.guessed_album
        else 0.5
    )

    breakdown = {
        "count": count_score,
        "titles": titles_score,
        "artist": artist_score,
        "duration": duration_score,
        "album": album_score,
    }
    weights = SINGLE_WEIGHTS if local_count == 1 else WEIGHTS
    score = sum(weights[key] * value for key, value in breakdown.items())

    delta = _release_bonus(release, score, local_count, release_count, config)
    score = max(0.0, min(1.0, score + delta))
    breakdown["bonus"] = delta

    release.score = round(score, 4)
    release.breakdown = {k: round(v, 4) for k, v in breakdown.items()}
    release.mapping = mapping
    return release.score


def _release_bonus(
    release: ReleaseMatch,
    score: float,
    local_count: int,
    release_count: int,
    config: MatchingConfig,
) -> float:
    """Модификаторы за качество самого релиза.

    Масштабируются по остатку до единицы, иначе при идеальном базовом
    совпадении обрезание по 1.0 стирало разницу между альбомом и сборником.
    """
    positive = 0.0
    negative = 0.0
    single = local_count == 1
    status = (release.status or "").lower()
    if status == "official":
        positive += 0.03
    elif status:
        # Бутлеги и промо содержат те же записи, что и оригинал, и без
        # штрафа выигрывают у альбома, особенно когда трек всего один.
        negative += 0.20 if single else 0.08
    if release.year:
        positive += 0.02
    if release.country and release.country in config.prefer_countries:
        positive += 0.02
    albumtype = (release.albumtype or "").lower()
    if albumtype.startswith("album"):
        positive += 0.02
    if "compilation" in albumtype:
        negative += 0.03
    if single and release_count > 25:
        # Одиночный трек уместнее привязать к альбому, чем к бокс-сету.
        negative += 0.05

    return positive * (1.0 - score) - negative * score


def recording_mapping(
    candidate: AlbumCandidate,
    release: ReleaseMatch,
    recordings: dict[int, dict],
) -> dict[int, int]:
    """Сопоставление по MBID записи, полученному от AcoustID.

    Отпечаток указывает на конкретную запись, поэтому догадки по
    названию и номеру трека здесь не нужны и только вредят.
    """
    index: dict[str, int] = {}
    for position, mb_track in enumerate(release.tracks):
        if mb_track.recording_id and mb_track.recording_id not in index:
            index[mb_track.recording_id] = position

    mapping: dict[int, int] = {}
    used: set[int] = set()
    for i in range(len(candidate.tracks)):
        item = recordings.get(i)
        if not item:
            continue
        # У одного отпечатка бывает несколько равнозначных записей
        # MusicBrainz: годится любая из них.
        wanted = item.get("recording_ids") or [item.get("recording_id")]
        target = None
        for recording_id in wanted:
            found = index.get(recording_id or "")
            if found is not None and found not in used:
                target = found
                break
        if target is None:
            continue
        mapping[i] = target
        used.add(target)
    return mapping


def score_release_by_fingerprint(
    candidate: AlbumCandidate,
    release: ReleaseMatch,
    recordings: dict[int, dict],
    config: MatchingConfig,
) -> float:
    """Скор релиза только по отпечаткам: ни тегов, ни имён файлов.

    Считаются две величины: какая доля файлов группы нашлась в этом
    релизе и насколько уверен был сам AcoustID.
    """
    mapping = recording_mapping(candidate, release, recordings)
    local_count = len(candidate.tracks)
    release_count = release.track_count or len(release.tracks)

    release.mapping = mapping
    release.source = "acoustid"
    if not mapping:
        # Ни одной записи группы в этом релизе нет: он не кандидат,
        # и бонусы за качество издания к нулю не прибавляются.
        release.score = 0.0
        release.breakdown = {"coverage": 0.0, "acoustid": 0.0, "bonus": 0.0}
        return 0.0

    coverage = len(mapping) / local_count if local_count else 0.0
    confidence = sum(
        float(recordings[i].get("score") or 0.0) for i in mapping
    ) / len(mapping)

    score = coverage * confidence
    breakdown = {"coverage": coverage, "acoustid": confidence}

    delta = _release_bonus(release, score, local_count, release_count, config)
    # Сборник содержит ту же запись, что и оригинальный альбом, и по
    # остальным признакам от него не отличается. Различает их только
    # исполнитель издания, и разница в сотые доли тут ничего не решает.
    if _is_foreign_compilation(release, recordings, mapping):
        delta -= _VARIOUS_PENALTY * score
        breakdown["various"] = -_VARIOUS_PENALTY
    score = max(0.0, min(1.0, score + delta))
    breakdown["bonus"] = delta

    release.score = round(score, 4)
    release.breakdown = {k: round(v, 4) for k, v in breakdown.items()}
    release.mapping = mapping
    release.source = "acoustid"
    return release.score


def _is_foreign_compilation(
    release: ReleaseMatch,
    recordings: dict[int, dict],
    mapping: dict[int, int],
) -> bool:
    """Издание «разных исполнителей» при том, что запись принадлежит одному."""
    from .providers.musicbrainz import is_various_name

    if not is_various_name(release.artist):
        return False
    for i in mapping:
        artist = (recordings.get(i) or {}).get("artist")
        if artist and not is_various_name(artist):
            return True
    return False


def rank_by_fingerprint(
    candidate: AlbumCandidate,
    releases: list[ReleaseMatch],
    recordings: dict[int, dict],
    config: MatchingConfig,
) -> list[ReleaseMatch]:
    """Оценивает релизы по отпечаткам и сортирует по убыванию."""
    for release in releases:
        score_release_by_fingerprint(candidate, release, recordings, config)
    return sorted(releases, key=lambda r: r.score, reverse=True)


def _dominant_artist(candidate: AlbumCandidate) -> Optional[str]:
    counts: dict[str, int] = {}
    for track in candidate.tracks:
        name = (track.tags.albumartist or track.tags.artist or "").strip()
        if name:
            counts[name] = counts.get(name, 0) + 1
    if not counts:
        return None
    return max(counts.items(), key=lambda item: item[1])[0]


def rank_releases(
    candidate: AlbumCandidate,
    releases: list[ReleaseMatch],
    config: MatchingConfig,
) -> list[ReleaseMatch]:
    """Считает скор каждому релизу и сортирует по убыванию."""
    for release in releases:
        score_release(candidate, release, config)
    return sorted(releases, key=lambda r: r.score, reverse=True)
