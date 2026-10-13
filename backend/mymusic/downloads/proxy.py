"""Прокси из настроек загрузки для запросов, которые делает не yt-dlp.

yt-dlp получает адрес прокси сам (см. ytdl.py). Поиск YouTube Music, поток
прослушивания и обложка загрузки идут через requests: им адрес передаётся
отсюда, иначе настройка действовала бы только на саму загрузку.
"""

from __future__ import annotations

from typing import Optional


def requests_proxies(proxy: Optional[str]) -> Optional[dict[str, str]]:
    """Адрес прокси в виде, который понимает requests. None значит маршрут системы.

    Схемы те же, что у yt-dlp: http, https, socks4, socks5 и socks5h
    (с ним имена узлов разрешает сам прокси).
    """
    address = (proxy or "").strip()
    return {"http": address, "https": address} if address else None
