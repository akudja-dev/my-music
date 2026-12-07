"""Шаблоны имён и санитизация путей под Windows."""

from __future__ import annotations

import os
import re
import string
from pathlib import Path
from typing import Any, Iterable, Optional

# Символы, запрещённые в именах файлов Windows, и их безопасные замены.
_REPLACEMENTS = {
    "<": "(",
    ">": ")",
    ":": " -",
    '"': "'",
    "/": "-",
    "\\": "-",
    "|": "-",
    "?": "",
    "*": "",
}

_RESERVED = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}

_CONTROL_RE = re.compile(r"[\x00-\x1f\x7f]")
_SPACES_RE = re.compile(r"\s{2,}")
_EMPTY_BRACKETS_RE = re.compile(r"\(\s*\)|\[\s*\]|\{\s*\}")
_SEP_RE = re.compile(r"[\\/]+")

MAX_COMPONENT = 120
MAX_PATH = 240


class _SafeFormatter(string.Formatter):
    """Форматтер, который не падает на отсутствующих или пустых полях."""

    def get_value(self, key: Any, args: tuple, kwargs: dict) -> Any:
        if isinstance(key, str):
            return kwargs.get(key, "")
        return super().get_value(key, args, kwargs)

    def format_field(self, value: Any, format_spec: str) -> str:
        if value is None or value == "":
            return ""
        try:
            return format(value, format_spec)
        except (ValueError, TypeError):
            return str(value)


_FORMATTER = _SafeFormatter()


def sanitize_value(value: str) -> str:
    """Заменяет запрещённые символы внутри значения тега.

    Применяется ДО подстановки в шаблон, чтобы слэш внутри имени
    исполнителя (например AC/DC) не породил лишнюю папку.
    """
    if not value:
        return ""
    text = _CONTROL_RE.sub("", str(value))
    for bad, good in _REPLACEMENTS.items():
        text = text.replace(bad, good)
    return _SPACES_RE.sub(" ", text).strip()


def _cleanup(text: str) -> str:
    """Убирает следы незаполненных полей шаблона."""
    text = _EMPTY_BRACKETS_RE.sub("", text)
    text = _SPACES_RE.sub(" ", text)
    text = re.sub(r"\s+([),\]])", r"\1", text)
    return text.strip(" -_.,")


def finalize_component(name: str, max_len: int = MAX_COMPONENT) -> str:
    """Приводит один сегмент пути к виду, допустимому в Windows."""
    text = sanitize_value(name)
    text = _cleanup(text)
    text = text.rstrip(" .")
    if not text:
        return "Unknown"
    if len(text) > max_len:
        cut = text[:max_len]
        space = cut.rfind(" ")
        if space > max_len * 0.6:
            cut = cut[:space]
        text = cut.rstrip(" .-_")
    stem = text.split(".")[0].upper()
    if stem in _RESERVED:
        text = f"_{text}"
    return text or "Unknown"


def render_template(template: str, values: dict[str, Any]) -> str:
    """Подставляет значения в шаблон, безопасно переживая пустые поля."""
    safe = {
        key: (sanitize_value(val) if isinstance(val, str) else val)
        for key, val in values.items()
    }
    return _FORMATTER.vformat(template, (), safe)


def render_components(template: str, values: dict[str, Any]) -> list[str]:
    """Шаблон с разделителями превращается в список сегментов пути."""
    rendered = render_template(template, values)
    parts = [p for p in _SEP_RE.split(rendered) if p.strip()]
    return [finalize_component(p) for p in parts] or ["Unknown"]


def build_target(
    root: Path,
    dir_template: str,
    file_template: str,
    values: dict[str, Any],
    extension: str,
) -> Path:
    """Собирает полный целевой путь файла."""
    dir_parts = render_components(dir_template, values)
    file_parts = render_components(file_template, values)
    # Имя файла берём как последний сегмент, остальное считаем подпапками.
    dir_parts.extend(file_parts[:-1])
    stem = file_parts[-1]
    ext = extension if extension.startswith(".") else f".{extension}"
    return _fit(root, dir_parts, stem, ext)


def _fit(root: Path, dir_parts: list[str], stem: str, ext: str) -> Path:
    """Ужимает сегменты, если полный путь получается слишком длинным."""
    candidate = root.joinpath(*dir_parts, stem + ext)
    if len(str(candidate)) <= MAX_PATH:
        return candidate

    budget = MAX_PATH - len(str(root)) - len(ext) - len(dir_parts) - 1
    per_part = max(24, budget // (len(dir_parts) + 1))
    dir_parts = [finalize_component(p, per_part) for p in dir_parts]
    stem = finalize_component(stem, per_part)
    candidate = root.joinpath(*dir_parts, stem + ext)
    if len(str(candidate)) <= MAX_PATH:
        return candidate

    # Последний рубеж: обрезаем имя файла до того, что осталось.
    left = MAX_PATH - len(str(root.joinpath(*dir_parts))) - len(ext) - 1
    stem = finalize_component(stem, max(8, left))
    return root.joinpath(*dir_parts, stem + ext)


def unique_target(path: Path, taken: Optional[set[str]] = None) -> Path:
    """Добавляет числовой суффикс, если путь занят."""
    taken = taken or set()
    key = str(path).lower()
    if key not in taken and not path.exists():
        return path
    for index in range(2, 1000):
        candidate = path.with_name(f"{path.stem} ({index}){path.suffix}")
        if str(candidate).lower() not in taken and not candidate.exists():
            return candidate
    raise RuntimeError(f"не удалось подобрать свободное имя для {path}")


def long_path(path: Path) -> str:
    """Путь в форме, которую Windows примет при длине свыше 260 символов."""
    text = os.path.abspath(str(path))
    if os.name != "nt" or text.startswith("\\\\?\\"):
        return text
    if len(text) < 240:
        return text
    if text.startswith("\\\\"):
        return "\\\\?\\UNC\\" + text[2:]
    return "\\\\?\\" + text


def same_path(a: Path, b: Path) -> bool:
    """Сравнение путей с учётом регистронезависимости NTFS."""
    return os.path.normcase(os.path.abspath(str(a))) == os.path.normcase(
        os.path.abspath(str(b))
    )


def case_only_rename(a: Path, b: Path) -> bool:
    """Отличаются ли пути только регистром."""
    return same_path(a, b) and str(a) != str(b)


# --- Разбор имени файла, когда теги пустые -------------------------------

_TRACK_PREFIX_RE = re.compile(r"^\s*(?:(?P<disc>\d)[\s._-]*)??(?P<num>\d{1,3})\s*[.\-_)]\s+")
_TRACK_BARE_RE = re.compile(r"^\s*(?P<num>\d{1,3})\s+(?=\D)")
_NOISE_RE = re.compile(
    r"\b(?:official\s*(?:video|audio|music\s*video)|lyrics?|hd|hq|full\s*album|"
    r"audio|remastered\s*\d{4}|\d{3,4}kbps)\b",
    re.IGNORECASE,
)
_BRACKET_NOISE_RE = re.compile(
    r"[\[(]\s*(?:official[^)\]]*|lyrics?[^)\]]*|hd|hq|audio|www\.[^)\]]*|\d{3,4}\s*kbps)\s*[\])]",
    re.IGNORECASE,
)
_SPLIT_RE = re.compile(r"\s+[-–—]\s+|\s+_\s+")
# Идентификатор ролика YouTube: ровно 11 символов base64url в скобках.
_MEDIA_ID_RE = re.compile(r"\s*[\[(]([A-Za-z0-9_-]{11})[\])]")


def _looks_like_media_id(token: str) -> bool:
    """Отличает `[5X5KweDhsaI]` от обычного слова той же длины.

    Слово в скобках это `[Instrumental]` или `[Orchestral]`: одна
    заглавная в начале и никаких цифр. Идентификатор перемешан.
    """
    if any(ch.isdigit() for ch in token) or any(ch in "-_" for ch in token):
        return True
    return any(ch.isupper() for ch in token[1:])


def drop_media_id(text: str) -> str:
    """Убирает идентификатор ролика из имени скачанного файла."""
    return _MEDIA_ID_RE.sub(
        lambda m: " " if _looks_like_media_id(m.group(1)) else m.group(0), text
    )


def parse_filename(name: str) -> dict[str, Any]:
    """Пытается вытащить номер трека, исполнителя и название из имени файла.

    Возвращает словарь с ключами track, disc, artist, title.
    Отсутствующие значения равны None.
    """
    stem = Path(name).stem
    stem = drop_media_id(stem)
    stem = stem.replace("_", " ") if "_" in stem and " " not in stem else stem
    stem = _BRACKET_NOISE_RE.sub(" ", stem)
    stem = _NOISE_RE.sub(" ", stem)
    stem = _SPACES_RE.sub(" ", stem).strip()

    result: dict[str, Any] = {"track": None, "disc": None, "artist": None, "title": None}

    match = _TRACK_PREFIX_RE.match(stem) or _TRACK_BARE_RE.match(stem)
    if match:
        groups = match.groupdict()
        result["track"] = int(groups["num"])
        if groups.get("disc"):
            result["disc"] = int(groups["disc"])
        stem = stem[match.end():].strip()

    parts = [p.strip() for p in _SPLIT_RE.split(stem) if p.strip()]
    if len(parts) >= 2:
        result["artist"] = parts[0]
        result["title"] = " - ".join(parts[1:])
    elif parts:
        result["title"] = parts[0]

    if result["title"]:
        result["title"] = _cleanup(result["title"])
    if result["artist"]:
        result["artist"] = _cleanup(result["artist"])
    return result


def guess_from_dir(directory: Path) -> dict[str, Optional[str]]:
    """Пытается вытащить исполнителя, альбом и год из имени папки."""
    name = directory.name
    year = None
    year_match = re.search(r"[(\[]?((?:19|20)\d{2})[)\]]?", name)
    if year_match:
        year = year_match.group(1)
        name = name[: year_match.start()] + name[year_match.end():]
    name = _cleanup(name)
    parts = [p.strip() for p in _SPLIT_RE.split(name) if p.strip()]
    artist = parts[0] if len(parts) >= 2 else None
    album = " - ".join(parts[1:]) if len(parts) >= 2 else (parts[0] if parts else None)
    return {"artist": artist, "album": album, "year": year}


def iter_parents_until(path: Path, root: Path) -> Iterable[Path]:
    """Родительские папки от path до root включительно."""
    current = path if path.is_dir() else path.parent
    root_norm = os.path.normcase(os.path.abspath(str(root)))
    while True:
        yield current
        if os.path.normcase(os.path.abspath(str(current))) == root_norm:
            return
        parent = current.parent
        if parent == current:
            return
        current = parent
