"""Подхват папок, которые уже есть в библиотеке.

Шаблон строит имя папки из тегов релиза, а в библиотеке исполнитель
давно лежит под немного другим именем: в другом регистре, кириллицей
вместо латиницы, без артикля. Папка-близнец рядом со старой хуже
старого имени, поэтому совпадающая по ключу папка берётся как есть.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from .grouping import normalize_key
from .providers.match import latin

_ARTICLE = "the "


def folder_key(name: str) -> str:
    """Ключ сравнения имён папок: регистр, знаки, диакритика, письменность и артикль не важны."""
    key = normalize_key(latin(name))
    if key.startswith(_ARTICLE) and len(key) > len(_ARTICLE):
        key = key[len(_ARTICLE):]
    return key


class ExistingDirs:
    """Подменяет папки целевого пути существующими близнецами. Содержимое папок читается один раз."""

    def __init__(self) -> None:
        self._listings: dict[str, Optional[list[str]]] = {}

    def resolve(self, root: Path, target: Path) -> Path:
        try:
            parts = target.relative_to(root).parts
        except ValueError:
            return target
        current = root
        for index, part in enumerate(parts[:-1]):
            names = self._names(current)
            if names is None:
                # Дальше папок ещё нет: остаток пути создастся как в шаблоне.
                return current.joinpath(*parts[index:])
            current = current / _pick(part, names)
        return current / parts[-1]

    def _names(self, directory: Path) -> Optional[list[str]]:
        key = os.path.normcase(str(directory))
        if key not in self._listings:
            try:
                with os.scandir(directory) as entries:
                    self._listings[key] = [entry.name for entry in entries if entry.is_dir()]
            except OSError:
                self._listings[key] = None
        return self._listings[key]


def _pick(part: str, names: list[str]) -> str:
    if part in names:
        return part
    folded = [name for name in names if name.casefold() == part.casefold()]
    if len(folded) == 1:
        return folded[0]
    key = folder_key(part)
    twins = [name for name in names if folder_key(name) == key]
    # Два разных близнеца: какой из них «тот самый», не угадать.
    return twins[0] if len(twins) == 1 else part
