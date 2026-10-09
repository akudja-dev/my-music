"""Проверка ключей Last.fm и AcoustID пробным запросом к их API."""

from __future__ import annotations

from typing import Any, Callable, Optional

import requests

LASTFM_URL = "https://ws.audioscrobbler.com/2.0/"
ACOUSTID_URL = "https://api.acoustid.org/v2/lookup"
# Любой track id AcoustID: важен ответ про ключ, а не про трек.
PROBE_TRACK_ID = "9ff43b6a-4f16-427c-93c2-92307ca505e0"

JsonGetter = Callable[[str, dict[str, Any]], Optional[dict[str, Any]]]


def requests_get_json(url: str, params: dict[str, Any]) -> Optional[dict[str, Any]]:
    """GET с разбором JSON. Код ответа не важен: ошибки ключей приходят телом."""
    try:
        response = requests.get(url, params=params, timeout=15, headers={"User-Agent": "MyMusic"})
        data = response.json()
    except (requests.RequestException, ValueError):
        return None
    return data if isinstance(data, dict) else None


def verify_lastfm(key: Optional[str], get: JsonGetter = requests_get_json) -> str:
    if not key:
        return "missing"
    data = get(LASTFM_URL, {"method": "artist.getinfo", "artist": "Cher", "api_key": key, "format": "json"})
    if data is None:
        return "error"
    # 10: неверный ключ, 26: ключ заблокирован.
    if data.get("error") in (10, 26):
        return "invalid"
    return "ok" if "artist" in data else "error"


def verify_acoustid(key: Optional[str], get: JsonGetter = requests_get_json) -> str:
    if not key:
        return "missing"
    data = get(ACOUSTID_URL, {"client": key, "trackid": PROBE_TRACK_ID})
    if data is None:
        return "error"
    if data.get("status") == "ok":
        return "ok"
    error = data.get("error") or {}
    return "invalid" if error.get("code") == 4 else "error"
