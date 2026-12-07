"""Единый интерфейс чтения и записи тегов поверх mutagen.

Один и тот же TagSet читается и пишется для ID3 (mp3, wav, aiff),
Vorbis (flac, ogg, opus), MP4 (m4a, mp4) и ASF (wma).
"""

from __future__ import annotations

import base64
import struct
from pathlib import Path
from typing import Any, Optional

import mutagen
from mutagen import aiff, asf, flac, id3, mp3, mp4, oggopus, oggvorbis, wave

from .models import TagSet
from .naming import long_path

SUPPORTED_EXTENSIONS = {
    ".mp3", ".flac", ".m4a", ".mp4", ".ogg", ".oga", ".opus",
    ".wma", ".wav", ".aiff", ".aif",
}

MB_OWNER = "http://musicbrainz.org"


class TagError(Exception):
    """Не удалось прочитать или записать теги."""


# --- Вспомогательные преобразования --------------------------------------


def _to_int(value: Any) -> Optional[int]:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    digits = ""
    for char in text:
        if char.isdigit():
            digits += char
        elif digits:
            break
    try:
        return int(digits) if digits else None
    except ValueError:
        return None


def _split_pair(value: Any) -> tuple[Optional[int], Optional[int]]:
    """Разбирает значения вида 3/12."""
    if value is None:
        return None, None
    text = str(value)
    if "/" in text:
        left, right = text.split("/", 1)
        return _to_int(left), _to_int(right)
    return _to_int(text), None


def _first(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, (list, tuple)):
        for item in value:
            text = _first(item)
            if text:
                return text
        return None
    if isinstance(value, bytes):
        try:
            value = value.decode("utf-8", "replace")
        except Exception:
            return None
    text = str(value).strip()
    return text or None


def _to_bool(value: Any) -> Optional[bool]:
    text = _first(value)
    if text is None:
        return None
    return text.strip().lower() in {"1", "true", "yes", "on"}


def _pair_text(number: Optional[int], total: Optional[int]) -> Optional[str]:
    if number is None:
        return None
    return f"{number}/{total}" if total else str(number)


# --- Базовый адаптер ------------------------------------------------------


# Тип картинки «исполнитель» в ID3, FLAC и ASF. Обложка: тип 3.
ARTIST_PICTURE = 8


class BaseAdapter:
    """Общий контракт адаптеров формата.

    Обложка (read_art, write_art, remove_art) и фото исполнителя (*_artist_art)
    живут рядом и не трогают друг друга.
    """

    #: Умеет ли формат картинку с типом «исполнитель»: у MP4 типов картинок нет.
    artist_art_supported = True

    def __init__(self, path: Path, audio: mutagen.FileType) -> None:
        self.path = path
        self.audio = audio

    @property
    def duration(self) -> float:
        info = getattr(self.audio, "info", None)
        return float(getattr(info, "length", 0.0) or 0.0)

    @property
    def bitrate(self) -> int:
        info = getattr(self.audio, "info", None)
        return int(getattr(info, "bitrate", 0) or 0)

    def read_tags(self) -> TagSet:  # pragma: no cover - переопределяется
        raise NotImplementedError

    def write_tags(self, tags: TagSet) -> None:  # pragma: no cover
        raise NotImplementedError

    def read_art(self) -> Optional[bytes]:  # pragma: no cover
        raise NotImplementedError

    def write_art(self, data: bytes, mime: str = "image/jpeg") -> None:  # pragma: no cover
        raise NotImplementedError

    def remove_art(self) -> None:  # pragma: no cover
        raise NotImplementedError

    def read_artist_art(self) -> Optional[bytes]:  # pragma: no cover
        raise NotImplementedError

    def write_artist_art(self, data: bytes, mime: str = "image/jpeg") -> None:  # pragma: no cover
        raise NotImplementedError

    def remove_artist_art(self) -> None:  # pragma: no cover
        raise NotImplementedError

    def clear_managed(self) -> None:  # pragma: no cover
        """Стирает все поля, которыми управляет скрипт.

        Нужно для точного отката: иначе поле, которого не было
        в исходнике, осталось бы от неудачного прогона.
        """
        raise NotImplementedError

    def save(self) -> None:
        self.audio.save()


# --- ID3: mp3, wav, aiff --------------------------------------------------


_ID3_TEXT = {
    "title": "TIT2",
    "artist": "TPE1",
    "albumartist": "TPE2",
    "album": "TALB",
    "genre": "TCON",
    "composer": "TCOM",
    "isrc": "TSRC",
    "label": "TPUB",
}

_ID3_TXXX = {
    "mb_releaseid": "MusicBrainz Album Id",
    "mb_releasegroupid": "MusicBrainz Release Group Id",
    "mb_artistid": "MusicBrainz Artist Id",
    "mb_albumartistid": "MusicBrainz Album Artist Id",
    "albumtype": "MusicBrainz Album Type",
    "country": "MusicBrainz Album Release Country",
    "catalognumber": "CATALOGNUMBER",
}


class ID3Adapter(BaseAdapter):
    """mp3, wav и aiff: теги в чанке ID3v2."""

    def _tags(self) -> id3.ID3:
        if self.audio.tags is None:
            self.audio.add_tags()
        return self.audio.tags

    @staticmethod
    def _text(tags: id3.ID3, key: str) -> Optional[str]:
        frame = tags.get(key)
        if frame is None:
            return None
        values = getattr(frame, "text", None)
        if not values:
            return None
        joined = "; ".join(str(v) for v in values if str(v).strip())
        return joined or None

    def read_tags(self) -> TagSet:
        tags = self.audio.tags
        result = TagSet()
        if tags is None:
            return result

        for field, frame_id in _ID3_TEXT.items():
            setattr(result, field, self._text(tags, frame_id))

        for field, desc in _ID3_TXXX.items():
            setattr(result, field, self._text(tags, f"TXXX:{desc}"))

        result.date = self._text(tags, "TDRC") or self._text(tags, "TYER")
        result.originaldate = self._text(tags, "TDOR") or self._text(tags, "TORY")
        result.tracknumber, result.tracktotal = _split_pair(self._text(tags, "TRCK"))
        result.discnumber, result.disctotal = _split_pair(self._text(tags, "TPOS"))
        result.compilation = _to_bool(self._text(tags, "TCMP"))

        comments = [f for k, f in tags.items() if k.startswith("COMM")]
        if comments:
            texts = [str(v) for v in comments[0].text if str(v).strip()]
            result.comment = "; ".join(texts) or None

        ufid = tags.get(f"UFID:{MB_OWNER}")
        if ufid is not None and getattr(ufid, "data", None):
            result.mb_recordingid = ufid.data.decode("ascii", "ignore").strip() or None
        return result

    def write_tags(self, tags_in: TagSet) -> None:
        tags = self._tags()

        for field, frame_id in _ID3_TEXT.items():
            value = getattr(tags_in, field)
            if value:
                frame_cls = getattr(id3, frame_id)
                tags.setall(frame_id, [frame_cls(encoding=3, text=[str(value)])])

        if tags_in.date:
            tags.delall("TYER")
            tags.setall("TDRC", [id3.TDRC(encoding=3, text=[str(tags_in.date)])])
        if tags_in.originaldate:
            tags.setall("TDOR", [id3.TDOR(encoding=3, text=[str(tags_in.originaldate)])])

        track = _pair_text(tags_in.tracknumber, tags_in.tracktotal)
        if track:
            tags.setall("TRCK", [id3.TRCK(encoding=3, text=[track])])
        disc = _pair_text(tags_in.discnumber, tags_in.disctotal)
        if disc:
            tags.setall("TPOS", [id3.TPOS(encoding=3, text=[disc])])

        if tags_in.compilation is not None:
            tags.setall("TCMP", [id3.TCMP(encoding=3, text=["1" if tags_in.compilation else "0"])])

        if tags_in.comment:
            # Только комментарий без описания: служебные COMM других программ
            # (например iTunNORM) не трогаем.
            tags.delall("COMM::eng")
            tags.add(id3.COMM(encoding=3, lang="eng", desc="", text=[str(tags_in.comment)]))

        for field, desc in _ID3_TXXX.items():
            value = getattr(tags_in, field)
            if value:
                tags.delall(f"TXXX:{desc}")
                tags.add(id3.TXXX(encoding=3, desc=desc, text=[str(value)]))

        if tags_in.mb_recordingid:
            tags.delall(f"UFID:{MB_OWNER}")
            tags.add(id3.UFID(owner=MB_OWNER, data=tags_in.mb_recordingid.encode("ascii")))

    def read_art(self) -> Optional[bytes]:
        tags = self.audio.tags
        if tags is None:
            return None
        pictures = [f for k, f in tags.items() if k.startswith("APIC") and f.type != ARTIST_PICTURE]
        if not pictures:
            return None
        front = [p for p in pictures if getattr(p, "type", 0) == 3]
        return (front or pictures)[0].data

    def write_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        tags = self._tags()
        self.remove_art()
        tags.add(id3.APIC(encoding=3, mime=mime, type=3, desc="Cover", data=data))

    def remove_art(self) -> None:
        self._drop_pictures(lambda kind: kind != ARTIST_PICTURE)

    def read_artist_art(self) -> Optional[bytes]:
        tags = self.audio.tags
        if tags is None:
            return None
        found = [f for k, f in tags.items() if k.startswith("APIC") and f.type == ARTIST_PICTURE]
        return found[0].data if found else None

    def write_artist_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        tags = self._tags()
        self.remove_artist_art()
        tags.add(id3.APIC(encoding=3, mime=mime, type=ARTIST_PICTURE, desc="Artist", data=data))

    def remove_artist_art(self) -> None:
        self._drop_pictures(lambda kind: kind == ARTIST_PICTURE)

    def _drop_pictures(self, matches) -> None:
        tags = self.audio.tags
        if tags is None:
            return
        for key in [k for k, f in list(tags.items()) if k.startswith("APIC") and matches(f.type)]:
            del tags[key]

    def clear_managed(self) -> None:
        tags = self.audio.tags
        if tags is None:
            return
        for frame_id in _ID3_TEXT.values():
            tags.delall(frame_id)
        for desc in _ID3_TXXX.values():
            tags.delall(f"TXXX:{desc}")
        for frame_id in ("TDRC", "TYER", "TDOR", "TORY", "TRCK", "TPOS", "TCMP"):
            tags.delall(frame_id)
        tags.delall("COMM::eng")
        tags.delall(f"UFID:{MB_OWNER}")

    def save(self) -> None:
        if isinstance(self.audio, mp3.MP3):
            self.audio.save(v2_version=4)
        else:
            self.audio.save()


# --- Vorbis: flac, ogg, opus ---------------------------------------------


_VORBIS_MAP = {
    "title": ["title"],
    "artist": ["artist"],
    "albumartist": ["albumartist", "album artist"],
    "album": ["album"],
    "date": ["date", "year"],
    "originaldate": ["originaldate", "originalyear"],
    "genre": ["genre"],
    "composer": ["composer"],
    "isrc": ["isrc"],
    "comment": ["comment", "description"],
    "albumtype": ["releasetype", "musicbrainz_albumtype"],
    "country": ["releasecountry"],
    "label": ["label", "organization"],
    "catalognumber": ["catalognumber"],
    "mb_recordingid": ["musicbrainz_trackid", "musicbrainz_recordingid"],
    "mb_releaseid": ["musicbrainz_albumid"],
    "mb_releasegroupid": ["musicbrainz_releasegroupid"],
    "mb_artistid": ["musicbrainz_artistid"],
    "mb_albumartistid": ["musicbrainz_albumartistid"],
}

_VORBIS_WRITE_KEY = {field: keys[0] for field, keys in _VORBIS_MAP.items()}


class VorbisAdapter(BaseAdapter):
    """flac, ogg и opus: комментарии Vorbis."""

    def _get(self, keys: list[str]) -> Optional[str]:
        for key in keys:
            value = self.audio.get(key)
            text = _first(value)
            if text:
                return text
        return None

    def read_tags(self) -> TagSet:
        result = TagSet()
        if self.audio.tags is None:
            return result
        for field, keys in _VORBIS_MAP.items():
            setattr(result, field, self._get(keys))

        number, total = _split_pair(self._get(["tracknumber"]))
        result.tracknumber = number
        result.tracktotal = total or _to_int(self._get(["tracktotal", "totaltracks"]))

        number, total = _split_pair(self._get(["discnumber"]))
        result.discnumber = number
        result.disctotal = total or _to_int(self._get(["disctotal", "totaldiscs"]))

        result.compilation = _to_bool(self._get(["compilation"]))
        return result

    def write_tags(self, tags_in: TagSet) -> None:
        if self.audio.tags is None:
            self.audio.add_tags()
        for field, key in _VORBIS_WRITE_KEY.items():
            value = getattr(tags_in, field)
            if value:
                self.audio[key] = [str(value)]
        if tags_in.tracknumber is not None:
            self.audio["tracknumber"] = [str(tags_in.tracknumber)]
        if tags_in.tracktotal is not None:
            self.audio["tracktotal"] = [str(tags_in.tracktotal)]
            self.audio["totaltracks"] = [str(tags_in.tracktotal)]
        if tags_in.discnumber is not None:
            self.audio["discnumber"] = [str(tags_in.discnumber)]
        if tags_in.disctotal is not None:
            self.audio["disctotal"] = [str(tags_in.disctotal)]
            self.audio["totaldiscs"] = [str(tags_in.disctotal)]
        if tags_in.compilation is not None:
            self.audio["compilation"] = ["1" if tags_in.compilation else "0"]

    def read_art(self) -> Optional[bytes]:
        pictures = [p for p in self._pictures() if p.type != ARTIST_PICTURE]
        if pictures:
            front = [p for p in pictures if p.type == 3]
            return (front or pictures)[0].data
        if isinstance(self.audio, flac.FLAC):
            return None
        legacy = self.audio.get("coverart")
        if legacy:
            try:
                return base64.b64decode(_first(legacy) or "")
            except Exception:
                return None
        return None

    def write_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        picture = flac.Picture()
        picture.data = data
        picture.type = 3
        picture.mime = mime
        picture.desc = "Cover"
        if not isinstance(self.audio, flac.FLAC):
            if self.audio.tags is None:
                self.audio.add_tags()
            self.audio.pop("coverart", None)
            self.audio.pop("coverartmime", None)
        self._set_pictures([picture] + [p for p in self._pictures() if p.type == ARTIST_PICTURE])

    def remove_art(self) -> None:
        if not isinstance(self.audio, flac.FLAC):
            if self.audio.tags is None:
                return
            self.audio.pop("coverart", None)
            self.audio.pop("coverartmime", None)
        self._set_pictures([p for p in self._pictures() if p.type == ARTIST_PICTURE])

    def read_artist_art(self) -> Optional[bytes]:
        found = [p for p in self._pictures() if p.type == ARTIST_PICTURE]
        return found[0].data if found else None

    def write_artist_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        picture = flac.Picture()
        picture.data = data
        picture.type = ARTIST_PICTURE
        picture.mime = mime
        picture.desc = "Artist"
        if not isinstance(self.audio, flac.FLAC) and self.audio.tags is None:
            self.audio.add_tags()
        self._set_pictures([p for p in self._pictures() if p.type != ARTIST_PICTURE] + [picture])

    def remove_artist_art(self) -> None:
        if not isinstance(self.audio, flac.FLAC) and self.audio.tags is None:
            return
        self._set_pictures([p for p in self._pictures() if p.type != ARTIST_PICTURE])

    def _pictures(self) -> list:
        """Картинки файла: у FLAC свои блоки, у Ogg base64 в metadata_block_picture."""
        if isinstance(self.audio, flac.FLAC):
            return list(self.audio.pictures)
        if self.audio.tags is None:
            return []
        pictures = []
        for encoded in self.audio.get("metadata_block_picture") or []:
            try:
                pictures.append(flac.Picture(base64.b64decode(encoded)))
            except Exception:
                continue
        return pictures

    def _set_pictures(self, pictures: list) -> None:
        if isinstance(self.audio, flac.FLAC):
            self.audio.clear_pictures()
            for picture in pictures:
                self.audio.add_picture(picture)
            return
        if pictures:
            self.audio["metadata_block_picture"] = [
                base64.b64encode(picture.write()).decode("ascii") for picture in pictures
            ]
        else:
            self.audio.pop("metadata_block_picture", None)

    def clear_managed(self) -> None:
        if self.audio.tags is None:
            return
        keys = set()
        for names in _VORBIS_MAP.values():
            keys.update(names)
        keys.update(
            {
                "tracknumber", "tracktotal", "totaltracks",
                "discnumber", "disctotal", "totaldiscs", "compilation",
            }
        )
        for key in keys:
            self.audio.pop(key, None)


# --- MP4: m4a, mp4 --------------------------------------------------------


_MP4_TEXT = {
    "title": "\xa9nam",
    "artist": "\xa9ART",
    "albumartist": "aART",
    "album": "\xa9alb",
    "date": "\xa9day",
    "genre": "\xa9gen",
    "composer": "\xa9wrt",
    "comment": "\xa9cmt",
}

_MP4_FREEFORM = {
    "isrc": "ISRC",
    "label": "LABEL",
    "catalognumber": "CATALOGNUMBER",
    "originaldate": "originaldate",
    "albumtype": "MusicBrainz Album Type",
    "country": "MusicBrainz Album Release Country",
    "mb_recordingid": "MusicBrainz Track Id",
    "mb_releaseid": "MusicBrainz Album Id",
    "mb_releasegroupid": "MusicBrainz Release Group Id",
    "mb_artistid": "MusicBrainz Artist Id",
    "mb_albumartistid": "MusicBrainz Album Artist Id",
}


def _ff(name: str) -> str:
    return f"----:com.apple.iTunes:{name}"


class MP4Adapter(BaseAdapter):
    """m4a и mp4: атомы iTunes."""

    def read_tags(self) -> TagSet:
        result = TagSet()
        tags = self.audio.tags
        if tags is None:
            return result
        for field, atom in _MP4_TEXT.items():
            setattr(result, field, _first(tags.get(atom)))
        for field, name in _MP4_FREEFORM.items():
            setattr(result, field, _first(tags.get(_ff(name))))

        trkn = tags.get("trkn")
        if trkn:
            number, total = (list(trkn[0]) + [0, 0])[:2]
            result.tracknumber = number or None
            result.tracktotal = total or None
        disk = tags.get("disk")
        if disk:
            number, total = (list(disk[0]) + [0, 0])[:2]
            result.discnumber = number or None
            result.disctotal = total or None

        cpil = tags.get("cpil")
        if cpil is not None:
            result.compilation = bool(cpil[0]) if isinstance(cpil, list) else bool(cpil)
        return result

    def write_tags(self, tags_in: TagSet) -> None:
        if self.audio.tags is None:
            self.audio.add_tags()
        tags = self.audio.tags
        for field, atom in _MP4_TEXT.items():
            value = getattr(tags_in, field)
            if value:
                tags[atom] = [str(value)]
        for field, name in _MP4_FREEFORM.items():
            value = getattr(tags_in, field)
            if value:
                tags[_ff(name)] = [str(value).encode("utf-8")]
        if tags_in.tracknumber is not None:
            tags["trkn"] = [(int(tags_in.tracknumber), int(tags_in.tracktotal or 0))]
        if tags_in.discnumber is not None:
            tags["disk"] = [(int(tags_in.discnumber), int(tags_in.disctotal or 0))]
        if tags_in.compilation is not None:
            tags["cpil"] = bool(tags_in.compilation)

    def read_art(self) -> Optional[bytes]:
        tags = self.audio.tags
        if not tags:
            return None
        covers = tags.get("covr")
        if not covers:
            return None
        return bytes(covers[0])

    def write_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        if self.audio.tags is None:
            self.audio.add_tags()
        fmt = mp4.MP4Cover.FORMAT_PNG if "png" in mime else mp4.MP4Cover.FORMAT_JPEG
        self.audio.tags["covr"] = [mp4.MP4Cover(data, imageformat=fmt)]

    def remove_art(self) -> None:
        if self.audio.tags is not None:
            self.audio.tags.pop("covr", None)

    # У MP4 нет типов картинок: фото исполнителя плееры показали бы обложкой.
    artist_art_supported = False

    def read_artist_art(self) -> Optional[bytes]:
        return None

    def write_artist_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        return None

    def remove_artist_art(self) -> None:
        return None

    def clear_managed(self) -> None:
        tags = self.audio.tags
        if tags is None:
            return
        for atom in _MP4_TEXT.values():
            tags.pop(atom, None)
        for name in _MP4_FREEFORM.values():
            tags.pop(_ff(name), None)
        for atom in ("trkn", "disk", "cpil"):
            tags.pop(atom, None)


# --- ASF: wma -------------------------------------------------------------


_ASF_MAP = {
    "title": "Title",
    "artist": "Author",
    "albumartist": "WM/AlbumArtist",
    "album": "WM/AlbumTitle",
    "date": "WM/Year",
    "originaldate": "WM/OriginalReleaseYear",
    "genre": "WM/Genre",
    "composer": "WM/Composer",
    "isrc": "WM/ISRC",
    "comment": "Description",
    "label": "WM/Publisher",
    "catalognumber": "WM/CatalogNo",
    "albumtype": "MusicBrainz/Album Type",
    "country": "MusicBrainz/Album Release Country",
    "mb_recordingid": "MusicBrainz/Track Id",
    "mb_releaseid": "MusicBrainz/Album Id",
    "mb_releasegroupid": "MusicBrainz/Release Group Id",
    "mb_artistid": "MusicBrainz/Artist Id",
    "mb_albumartistid": "MusicBrainz/Album Artist Id",
}


def _pack_wm_picture(data: bytes, mime: str, ptype: int = 3, desc: str = "") -> bytes:
    return (
        bytes([ptype])
        + struct.pack("<I", len(data))
        + mime.encode("utf-16-le")
        + b"\x00\x00"
        + desc.encode("utf-16-le")
        + b"\x00\x00"
        + data
    )


def _unpack_wm_picture(blob: bytes) -> Optional[bytes]:
    try:
        size = struct.unpack("<I", blob[1:5])[0]
        rest = blob[5:]
        # Пропускаем MIME и описание: две строки UTF-16LE с нулевым терминатором.
        offset = 0
        for _ in range(2):
            while offset + 1 < len(rest):
                if rest[offset] == 0 and rest[offset + 1] == 0:
                    offset += 2
                    break
                offset += 2
        return rest[offset:offset + size] or None
    except Exception:
        return None


class ASFAdapter(BaseAdapter):
    """wma: атрибуты ASF."""

    def read_tags(self) -> TagSet:
        result = TagSet()
        tags = self.audio.tags
        if tags is None:
            return result
        for field, key in _ASF_MAP.items():
            setattr(result, field, _first([str(v) for v in tags.get(key, [])]))
        number, total = _split_pair(_first([str(v) for v in tags.get("WM/TrackNumber", [])]))
        result.tracknumber = number
        result.tracktotal = total
        number, total = _split_pair(_first([str(v) for v in tags.get("WM/PartOfSet", [])]))
        result.discnumber = number
        result.disctotal = total
        return result

    def _drop(self, key: str) -> None:
        """ASFTags не поддерживает pop с двумя аргументами."""
        tags = self.audio.tags
        if tags is not None and key in tags:
            del tags[key]

    def write_tags(self, tags_in: TagSet) -> None:
        if self.audio.tags is None:
            self.audio.add_tags()
        for field, key in _ASF_MAP.items():
            value = getattr(tags_in, field)
            if value:
                self.audio[key] = [asf.ASFUnicodeAttribute(str(value))]
        # Общее число треков и дисков в ASF хранится только внутри
        # той же строки, поэтому пишем в формате номер/всего.
        track = _pair_text(tags_in.tracknumber, tags_in.tracktotal)
        if track:
            self.audio["WM/TrackNumber"] = [asf.ASFUnicodeAttribute(track)]
        disc = _pair_text(tags_in.discnumber, tags_in.disctotal)
        if disc:
            self.audio["WM/PartOfSet"] = [asf.ASFUnicodeAttribute(disc)]

    def read_art(self) -> Optional[bytes]:
        for blob in self._picture_blobs():
            if blob[:1] != bytes([ARTIST_PICTURE]):
                data = _unpack_wm_picture(blob)
                if data:
                    return data
        return None

    def write_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        if self.audio.tags is None:
            self.audio.add_tags()
        artist = [b for b in self._picture_blobs() if b[:1] == bytes([ARTIST_PICTURE])]
        self._set_picture_blobs([_pack_wm_picture(data, mime)] + artist)

    def remove_art(self) -> None:
        self._set_picture_blobs([b for b in self._picture_blobs() if b[:1] == bytes([ARTIST_PICTURE])])

    def read_artist_art(self) -> Optional[bytes]:
        for blob in self._picture_blobs():
            if blob[:1] == bytes([ARTIST_PICTURE]):
                return _unpack_wm_picture(blob)
        return None

    def write_artist_art(self, data: bytes, mime: str = "image/jpeg") -> None:
        if self.audio.tags is None:
            self.audio.add_tags()
        others = [b for b in self._picture_blobs() if b[:1] != bytes([ARTIST_PICTURE])]
        self._set_picture_blobs(others + [_pack_wm_picture(data, mime, ptype=ARTIST_PICTURE, desc="Artist")])

    def remove_artist_art(self) -> None:
        self._set_picture_blobs([b for b in self._picture_blobs() if b[:1] != bytes([ARTIST_PICTURE])])

    def _picture_blobs(self) -> list[bytes]:
        tags = self.audio.tags
        if not tags:
            return []
        return [bytes(p.value) if hasattr(p, "value") else bytes(p) for p in tags.get("WM/Picture", [])]

    def _set_picture_blobs(self, blobs: list[bytes]) -> None:
        if blobs:
            self.audio["WM/Picture"] = [asf.ASFByteArrayAttribute(blob) for blob in blobs]
        else:
            self._drop("WM/Picture")

    def clear_managed(self) -> None:
        for key in list(_ASF_MAP.values()) + ["WM/TrackNumber", "WM/PartOfSet"]:
            self._drop(key)


# --- Фабрика --------------------------------------------------------------


def open_adapter(path: Path) -> BaseAdapter:
    """Открывает файл и подбирает адаптер по типу контейнера."""
    target = long_path(path)
    try:
        audio = mutagen.File(target)
    except Exception as exc:  # noqa: BLE001
        raise TagError(f"mutagen не смог открыть файл: {exc}") from exc
    if audio is None:
        raise TagError("неизвестный или повреждённый формат")

    if isinstance(audio, (mp3.MP3, wave.WAVE, aiff.AIFF)):
        return ID3Adapter(path, audio)
    if isinstance(audio, (flac.FLAC, oggvorbis.OggVorbis, oggopus.OggOpus)):
        return VorbisAdapter(path, audio)
    if isinstance(audio, mp4.MP4):
        return MP4Adapter(path, audio)
    if isinstance(audio, asf.ASF):
        return ASFAdapter(path, audio)
    raise TagError(f"формат {type(audio).__name__} не поддерживается")


def read_file(path: Path) -> tuple[TagSet, float, int, Optional[bytes]]:
    """Читает теги, длительность, битрейт и встроенную обложку."""
    adapter = open_adapter(path)
    tags = adapter.read_tags()
    art = None
    try:
        art = adapter.read_art()
    except Exception:  # noqa: BLE001
        art = None
    return tags, adapter.duration, adapter.bitrate, art


def write_file(
    path: Path,
    tags: TagSet,
    art: Optional[bytes] = None,
    art_mime: str = "image/jpeg",
    clear_first: bool = False,
    drop_art: bool = False,
    artist_art: Optional[bytes] = None,
    drop_artist_art: bool = False,
) -> None:
    """Пишет теги и, если переданы, обложку и фото исполнителя.

    clear_first стирает управляемые поля перед записью: нужно при откате,
    чтобы не осталось полей, которых в исходнике не было.
    drop_art удаляет встроенную обложку, drop_artist_art фото исполнителя.
    Где формат не различает типы картинок (MP4), фото исполнителя не пишется.
    """
    adapter = open_adapter(path)
    if clear_first:
        adapter.clear_managed()
    adapter.write_tags(tags)
    if drop_art:
        adapter.remove_art()
    elif art:
        adapter.write_art(art, art_mime)
    if drop_artist_art:
        adapter.remove_artist_art()
    elif artist_art and adapter.artist_art_supported:
        adapter.write_artist_art(artist_art, art_mime)
    try:
        adapter.save()
    except Exception as exc:  # noqa: BLE001
        raise TagError(f"не удалось сохранить теги: {exc}") from exc


def is_supported(path: Path) -> bool:
    return path.suffix.lower() in SUPPORTED_EXTENSIONS
