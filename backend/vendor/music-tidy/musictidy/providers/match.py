"""Сверка результатов поиска обложек с тем, что искали.

Поиск Deezer и iTunes неточный: на «исполнитель альбом» первым легко
приходит другой альбом того же исполнителя или одноимённый альбом другого.
"""

from __future__ import annotations

import re
from typing import Any, Callable, Iterable, Optional

from ..matching import norm_title, similarity

# Ниже этой похожести результат считается чужим: лучше остаться без обложки,
# чем встроить обложку другого альбома.
MIN_ARTIST = 0.8
MIN_TITLE = 0.85

Item = dict[str, Any]

# Гости в имени исполнителя: с ними поиск чаще всего не находит ничего.
_GUESTS_RE = re.compile(r"\s+[\(\[]?(?:feat\.?|featuring|ft\.?)\s+.*$", re.IGNORECASE)

# Каталоги часто записывают русских исполнителей латиницей: «Каста» там Kasta.
_LATIN = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z",
    "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r",
    "с": "s", "т": "t", "у": "u", "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh",
    "щ": "shch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
    "і": "i", "ї": "yi", "є": "ye", "ґ": "g", "ў": "u",
}


def search_query(artist: str, name: str) -> str:
    """Строка поиска: основной исполнитель без гостей и название."""
    main = _GUESTS_RE.sub("", artist or "").strip()
    return " ".join(part for part in (main, name) if part).strip()


def latin(text: Optional[str]) -> str:
    """Текст без регистра, кириллица записана латиницей."""
    return "".join(_LATIN.get(char, char) for char in (text or "").casefold())


def artist_similarity(found: Optional[str], wanted: Optional[str]) -> float:
    """Похожесть имён исполнителей; кириллица и её запись латиницей считаются одним именем."""
    return max(similarity(found, wanted), similarity(latin(found), latin(wanted)))


def best_match(
    items: Iterable[Item],
    artist: str,
    name: str,
    artist_of: Callable[[Item], Optional[str]],
    name_of: Callable[[Item], Optional[str]],
) -> Optional[Item]:
    """Результат с тем же исполнителем и названием; точное название важнее похожего.

    Без исполнителя (он неизвестен) сверяется одно название.
    """
    wanted = norm_title(name)
    best: Optional[Item] = None
    best_score = 0.0
    for item in items:
        if artist and artist_similarity(artist_of(item), artist) < MIN_ARTIST:
            continue
        found = name_of(item)
        score = 2.0 if norm_title(found) == wanted else similarity(found, name)
        if score >= MIN_TITLE and score > best_score:
            best, best_score = item, score
    return best
