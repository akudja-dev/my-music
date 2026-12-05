"""Перевод ошибок yt-dlp в понятные сообщения с действием."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from typing import Optional


@dataclass(frozen=True)
class UserError:
    code: str
    message: str
    action: Optional[str] = None

    def to_dict(self) -> dict:
        return asdict(self)


_RULES: list[tuple[str, UserError]] = [
    (r"unsupported url", UserError("unsupported_url", "Ссылка не поддерживается")),
    (r"confirm you.?re not a bot|use --cookies",
     UserError("sign_in", "YouTube просит войти: включите cookies из браузера в настройках загрузки",
               "enable_cookies")),
    (r"confirm your age|age.?restricted|inappropriate for some users",
     UserError("age_restricted", "Ролик с возрастным ограничением: включите cookies браузера, где выполнен вход",
               "enable_cookies")),
    (r"private video|video unavailable|has been removed|no longer available|"
     r"this video is not available|account associated with this video has been terminated",
     UserError("unavailable", "Ролик недоступен: удалён или закрыт")),
    (r"in your country|geo.?restrict",
     UserError("geo", "Недоступно в вашем регионе: попробуйте прокси", "set_proxy")),
    (r"javascript runtime|js runtime|js_runtimes",
     UserError("no_js_runtime", "Для YouTube нужен JS-рантайм: Deno, Node или Bun", "open_tools")),
    (r"(?:ffmpeg|ffprobe)(?: and ffmpeg)?(?: is)? not (?:found|installed)",
     UserError("no_ffmpeg", "Не найден ffmpeg", "open_tools")),
    (r"sponsorblock",
     UserError("sponsorblock", "SponsorBlock недоступен: вставки не вырезаны", "retry")),
    (r"http error 403",
     UserError("ytdlp_outdated", "Сайт отклонил загрузку: повторите, а если не поможет, обновите yt-dlp",
               "update_ytdlp")),
    (r"signature|nsig|requested format is not available|precondition check failed|po.?token|unable to extract|"
     r"page needs to be reloaded|n challenge solving failed",
     UserError("ytdlp_outdated", "YouTube изменил защиту: обновите yt-dlp", "update_ytdlp")),
    (r"timed out|getaddrinfo|connection (?:reset|refused|aborted)|forcibly closed|temporary failure|"
     r"network is unreachable|winerror 100(?:54|60|65)|winerror 11001|remote end closed|ssl",
     UserError("network", "Проблема с сетью, попробуйте ещё раз", "retry")),
    (r"no space left|winerror 112|disk full",
     UserError("disk_full", "На диске не хватает места")),
    (r"permission denied|access is denied|winerror 5\b",
     UserError("permission", "Нет доступа к папке")),
]
_COMPILED = [(re.compile(pattern, re.IGNORECASE), error) for pattern, error in _RULES]
_PREFIX = re.compile(r"^(?:error|warning):\s*(?:\[[^\]]+\]\s*[\w-]*:\s*)?", re.IGNORECASE)

ACTIONS: dict[str, Optional[str]] = {error.code: error.action for _, error in _COMPILED}
ACTIONS.update({"unknown": "retry", "no_library": "open_settings", "no_file": "retry"})


def classify_error(text: str) -> UserError:
    for pattern, error in _COMPILED:
        if pattern.search(text or ""):
            return error
    return UserError("unknown", _short(text), "retry")


def _short(text: str) -> str:
    cleaned = _PREFIX.sub("", (text or "").strip())
    return (cleaned or "Неизвестная ошибка")[:300]
