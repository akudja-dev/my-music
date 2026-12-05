"""Сверка трека с медиатекой по исполнителю, альбому и названию.

Модуль чистый: ни сети, ни диска. Ремикс, live и acoustic считаются
другим треком, а «(Official Video)», «(Original Mix)» и «feat. ...»
названия не меняют. Кириллица и её запись латиницей равны.
"""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import PurePath
from typing import Iterable, Optional

from musictidy.folders import folder_key
from musictidy.matching import norm_title
from musictidy.naming import drop_media_id, parse_filename
from musictidy.providers.match import latin

from ..downloads.metadata import clean_title

# Совместные треки: «A & B», «A feat. B», «A x B». Совпадение по любому из них.
_ARTIST_SPLIT = re.compile(
    r"\s*(?:[,;/&+]|\s(?:feat\.?|ft\.?|featuring|vs\.?|x)\s)\s*", re.IGNORECASE,
)
_BRACKETS = re.compile(r"[\(\[]([^)\]]*)[\)\]]")
_WORD = re.compile(r"[\w']+", re.UNICODE)
# Скобки только из этих слов название не меняют: та же запись, другая подпись.
_SAME_RECORDING = {
    "original", "mix", "version", "radio", "edit", "album", "single", "remaster", "remastered",
    "mono", "stereo", "explicit", "clean", "official", "video", "audio", "music", "lyric", "lyrics",
    "hd", "hq", "4k", "visualizer", "visualiser", "clip", "премьера", "клип",
}
_SAME_ALBUM = _SAME_RECORDING | {"deluxe", "edition", "expanded", "anniversary", "bonus", "tracks"}


def _drop_brackets(text: str, noise: set[str]) -> str:
    def keep(found: re.Match[str]) -> str:
        words = [word.casefold() for word in _WORD.findall(found.group(1))]
        if all(word in noise or word.isdigit() for word in words):
            return " "
        return found.group(0)

    return _BRACKETS.sub(keep, text)


def title_key(title: Optional[str]) -> str:
    if not title:
        return ""
    text = _drop_brackets(clean_title(drop_media_id(title)), _SAME_RECORDING)
    return latin(norm_title(text))


def album_key(album: Optional[str]) -> str:
    if not album:
        return ""
    return latin(norm_title(_drop_brackets(album, _SAME_ALBUM)))


def artist_keys(*names: Optional[str]) -> set[str]:
    """Ключи всех исполнителей: имя целиком и каждый участник."""
    keys: set[str] = set()
    for name in names:
        if not name:
            continue
        keys.add(folder_key(name))
        keys.update(folder_key(part) for part in _ARTIST_SPLIT.split(name) if part.strip())
    keys.discard("")
    return keys


def main_artist_keys(name: Optional[str]) -> set[str]:
    """Имя целиком и первый участник: гости трека не делают его треком гостя."""
    if not name:
        return set()
    parts = [part for part in _ARTIST_SPLIT.split(name) if part.strip()]
    keys = {folder_key(name), folder_key(parts[0]) if parts else ""}
    keys.discard("")
    return keys


@dataclass(frozen=True)
class LibraryTrack:
    """Файл медиатеки. path относительный, с прямыми слэшами."""

    path: str
    artist: Optional[str] = None
    albumartist: Optional[str] = None
    album: Optional[str] = None
    title: Optional[str] = None
    duration: Optional[float] = None

    @property
    def folder(self) -> Optional[str]:
        """Верхняя папка, обычно исполнитель. У файла в корне её нет."""
        parts = PurePath(self.path).parts
        return parts[0] if len(parts) > 1 else None


@dataclass(frozen=True)
class Found:
    track: LibraryTrack
    same_album: bool


class Lookup:
    """Треки медиатеки, разложенные по ключу названия."""

    def __init__(self, tracks: Iterable[LibraryTrack]) -> None:
        self._by_title: dict[str, list[tuple[LibraryTrack, set[str]]]] = defaultdict(list)
        self._by_folder: dict[str, list[LibraryTrack]] = defaultdict(list)
        # Ключ исполнителя -> треки: сверка отпечатком не перебирает всю медиатеку.
        self._by_artist: dict[str, dict[str, LibraryTrack]] = defaultdict(dict)
        self.size = 0
        for track in tracks:
            self.size += 1
            if track.folder:
                self._by_folder[track.folder.casefold()].append(track)
            parsed = parse_filename(PurePath(track.path).name)
            key = title_key(track.title or parsed.get("title"))
            if not key:
                continue
            keys = artist_keys(track.artist, track.albumartist, track.folder, parsed.get("artist"))
            self._by_title[key].append((track, keys))
            for artist_key in keys:
                self._by_artist[artist_key].setdefault(track.path, track)

    def find(self, artist: Optional[str], albumartist: Optional[str], album: Optional[str],
             title: Optional[str]) -> Optional[Found]:
        """Тот же трек: исполнитель и название совпали; с тем же альбомом лучше, чем с другим."""
        wanted = main_artist_keys(artist) | main_artist_keys(albumartist)
        key = title_key(title)
        if not wanted or not key:
            return None
        wanted_album = album_key(album)
        other: Optional[Found] = None
        for track, keys in self._by_title.get(key, ()):
            if not wanted & keys:
                continue
            if wanted_album and album_key(track.album) == wanted_album:
                return Found(track, same_album=True)
            other = other or Found(track, same_album=False)
        return other

    def by_artist(self, artist: Optional[str], albumartist: Optional[str]) -> list[LibraryTrack]:
        """Все треки этого исполнителя, по любому из ключей."""
        wanted = main_artist_keys(artist) | main_artist_keys(albumartist)
        if not wanted:
            return []
        seen: dict[str, LibraryTrack] = {}
        for key in wanted:
            for path, track in self._by_artist.get(key, {}).items():
                seen.setdefault(path, track)
        return list(seen.values())

    def in_folder(self, folder: str) -> list[LibraryTrack]:
        """Треки внутри верхней папки медиатеки, на любой глубине."""
        return list(self._by_folder.get(folder.casefold(), ()))
