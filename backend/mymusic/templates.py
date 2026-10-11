"""Шаблоны путей библиотеки: проверка и живой пример по правилам music-tidy.

Пример считает сам music-tidy (`build_target`), поэтому совпадает с тем, как
будут названы настоящие папки и файлы: те же замены символов и уборка пустых
скобок. Поля шаблонов повторяют `Planner._template_values`.
"""

from __future__ import annotations

import string
from pathlib import Path
from typing import Literal, Optional

from musictidy.naming import build_target
from pydantic import BaseModel

FIELDS = (
    "albumartist", "artist", "album", "title", "year", "date", "track", "disc",
    "genre", "albumtype", "country", "label", "catalognumber",
)
TEMPLATE_NAMES = ("album_dir", "compilation_dir", "track_file", "multidisc_file", "loose_dir", "loose_file")
FILE_TEMPLATES = ("track_file", "multidisc_file", "loose_file")

_PARSER = string.Formatter()
_EXAMPLE_ROOT = Path("C:/Music")

_ALBUM = {
    "albumartist": "Pink Floyd", "artist": "Pink Floyd", "album": "Animals", "title": "Dogs",
    "year": 1977, "date": "1977-01-23", "track": 2, "disc": 1, "genre": "Progressive Rock",
    "albumtype": "album", "country": "GB", "label": "Harvest", "catalognumber": "SHVL 815",
}
_MULTIDISC = {
    **_ALBUM, "albumartist": "The Beatles", "artist": "The Beatles", "album": "The Beatles",
    "title": "Birthday", "year": 1968, "date": "1968-11-22", "track": 1, "disc": 2, "genre": "Rock",
    "label": "Apple", "catalognumber": "PCS 7067",
}
_COMPILATION = {
    **_ALBUM, "albumartist": "Various Artists", "artist": "a-ha", "album": "Hits of the 80s",
    "title": "Take On Me", "year": 2005, "date": "2005-03-14", "track": 3, "disc": 1, "genre": "Pop",
    "albumtype": "compilation", "country": "XE", "label": "Sony", "catalognumber": "82876",
}
_LOOSE = {
    "albumartist": "Daft Punk", "artist": "Daft Punk", "album": "Unknown Album", "title": "One More Time",
    "year": "", "date": "", "track": None, "disc": None, "genre": "", "albumtype": "", "country": "",
    "label": "", "catalognumber": "",
}
_KINDS = (
    ("album", "album_dir", "track_file", _ALBUM, "flac"),
    ("multidisc", "album_dir", "multidisc_file", _MULTIDISC, "flac"),
    ("compilation", "compilation_dir", "track_file", _COMPILATION, "mp3"),
    ("loose", "loose_dir", "loose_file", _LOOSE, "opus"),
)


class TemplateSet(BaseModel):
    album_dir: str
    compilation_dir: str
    track_file: str
    multidisc_file: str
    loose_dir: str
    loose_file: str


class TemplateExample(BaseModel):
    kind: Literal["album", "multidisc", "compilation", "loose"]
    #: Путь относительно библиотеки; None, если в нужном шаблоне ошибка.
    path: Optional[str] = None


class TemplateProblem(BaseModel):
    template: str
    level: Literal["error", "warning"]
    message: str


class TemplatePreview(BaseModel):
    examples: list[TemplateExample]
    problems: list[TemplateProblem]


def template_error(template: str) -> Optional[str]:
    """Ошибка, с которой шаблон применить нельзя: music-tidy упал бы на подстановке."""
    if not template.strip():
        return "шаблон пуст"
    try:
        parsed = list(_PARSER.parse(template))
    except ValueError:
        return "фигурные скобки не закрыты: у каждой { должна быть пара }"
    for _literal, field, _spec, conversion in parsed:
        if field is None:
            continue
        if not field.strip() or field.strip().isdigit():
            return "в фигурных скобках нужно имя поля, например {title}"
        if conversion not in (None, "r", "s", "a"):
            return f"неизвестное преобразование !{conversion}"
    return None


def _field_names(template: str) -> list[str]:
    names: list[str] = []
    for _literal, field, _spec, _conversion in _PARSER.parse(template):
        if field is None:
            continue
        name = field.split(".", 1)[0].split("[", 1)[0]
        if name not in names:
            names.append(name)
    return names


def template_problems(name: str, template: str) -> list[TemplateProblem]:
    """Ошибка шаблона или предупреждения: неизвестные поля, файлы без названия трека."""
    error = template_error(template)
    if error:
        return [TemplateProblem(template=name, level="error", message=error)]
    fields = _field_names(template)
    problems = [
        TemplateProblem(template=name, level="warning", message=f"поле {{{field}}} неизвестно и останется пустым")
        for field in fields if field not in FIELDS
    ]
    if name in FILE_TEMPLATES and "title" not in fields:
        problems.append(TemplateProblem(template=name, level="warning",
                                        message="без {title} у файлов будут одинаковые имена"))
    return problems


def preview(templates: TemplateSet) -> TemplatePreview:
    """Проблемы шаблонов и пример пути для альбома, многодискового альбома, сборника и сингла."""
    values = templates.model_dump()
    problems = [problem for name in TEMPLATE_NAMES for problem in template_problems(name, values[name])]
    broken = {problem.template for problem in problems if problem.level == "error"}
    examples = []
    for kind, dir_name, file_name, sample, extension in _KINDS:
        path = None
        if dir_name not in broken and file_name not in broken:
            target = build_target(_EXAMPLE_ROOT, values[dir_name], values[file_name], sample, extension)
            path = str(target.relative_to(_EXAMPLE_ROOT))
        examples.append(TemplateExample(kind=kind, path=path))
    return TemplatePreview(examples=examples, problems=problems)
