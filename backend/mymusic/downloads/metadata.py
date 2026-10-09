"""Метаданные из yt-dlp: чистка названий роликов и угадывание тегов."""

from __future__ import annotations

import re
from typing import Any, Optional

from .models import TagGuess

# Скобки с мусором клипов: официальное видео, текст, качество, визуализатор.
_NOISE_WORDS = (
    r"official(?:\s+(?:music|lyric|hd|4k))?(?:\s+(?:video|audio|visuali[sz]er|clip))?",
    r"(?:music|lyric|lyrics)\s+video",
    r"lyrics?",
    r"visuali[sz]er",
    r"audio(?:\s+only)?",
    r"video(?:\s*clip)?",
    r"clip(?:\s+officiel)?",
    r"m/?v",
    r"(?:4k|hd)\s+remaster(?:ed)?",
    r"hd|hq|4k|8k|uhd|1080p|720p|60fps",
    r"explicit",
)
_BRACKET_NOISE = re.compile(
    r"\s*[\(\[\{]\s*(?:" + "|".join(_NOISE_WORDS) + r")\s*[\)\]\}]", re.IGNORECASE
)
_HASHTAGS = re.compile(r"(?:\s+#\w+)+\s*$")
# Дефис, короткое и длинное тире, тильда как разделитель «Исполнитель - Название».
_SEPARATOR = re.compile(r"\s+[-\u2013\u2014~]\s+")
_PIPE = re.compile(r"\s+[|\u2502\u2551]\s+")
_SPACES = re.compile(r"\s{2,}")
_TOPIC = re.compile(r"\s*-\s*topic$", re.IGNORECASE)
_OFFICIAL_SUFFIX = re.compile(r"\s+(?:official(?:\s+channel)?|music)$", re.IGNORECASE)
_YEAR = re.compile(r"(\d{4})")


def clean_title(title: Optional[str]) -> str:
    """Название ролика без мусора: (Official Video), [HQ], хэштеги, хвост после |."""
    text = _PIPE.split((title or "").strip())[0]
    previous = None
    # Мусор бывает подряд: (Official Video) (4K Remaster).
    while previous != text:
        previous = text
        text = _BRACKET_NOISE.sub("", text)
    text = _HASHTAGS.sub("", text)
    return _SPACES.sub(" ", text).strip(" -")


def clean_uploader(uploader: Optional[str]) -> Optional[str]:
    """Имя канала как имя исполнителя: без « - Topic» и «Official»."""
    name = (uploader or "").strip()
    if not name:
        return None
    name = _TOPIC.sub("", name)
    name = _OFFICIAL_SUFFIX.sub("", name)
    return name.strip() or None


def split_artist_title(title: Optional[str], uploader: Optional[str]) -> tuple[Optional[str], str]:
    """Исполнитель и название из «Исполнитель - Название», иначе исполнитель из канала."""
    cleaned = clean_title(title)
    parts = _SEPARATOR.split(cleaned, maxsplit=1)
    if len(parts) == 2 and parts[0].strip() and parts[1].strip():
        return parts[0].strip(), parts[1].strip()
    return clean_uploader(uploader), cleaned


def guess_tags(info: dict[str, Any]) -> TagGuess:
    """Теги по данным yt-dlp: музыкальные поля, если есть, иначе разбор заголовка."""
    track = str(info.get("track") or "").strip()
    artists = [str(name) for name in (info.get("artists") or []) if name]
    artist = str(info.get("artist") or "").strip() or ", ".join(artists) or str(info.get("creator") or "").strip()
    uploader = info.get("uploader") or info.get("channel")
    if track:
        title = track
        artist = artist or clean_uploader(uploader) or ""
    else:
        guessed, title = split_artist_title(info.get("title"), uploader)
        artist = artist or guessed or ""
    album_artists = [str(name) for name in (info.get("album_artists") or []) if name]
    albumartist = str(info.get("album_artist") or "").strip() or ", ".join(album_artists)
    year = _int(info.get("release_year")) or _year_of(info.get("release_date"))
    return TagGuess(
        title=title or None,
        artist=artist or None,
        album=str(info.get("album") or "").strip() or None,
        albumartist=albumartist or None,
        year=year,
        tracknumber=_int(info.get("track_number")),
        discnumber=_int(info.get("disc_number")),
    )


def _int(value: Any) -> Optional[int]:
    try:
        return int(value) if value not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _year_of(value: Any) -> Optional[int]:
    found = _YEAR.search(str(value or ""))
    return int(found.group(1)) if found else None
