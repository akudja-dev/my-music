"""Понятные сообщения для ошибок yt-dlp."""

from __future__ import annotations

import pytest

from mymusic.downloads.errors import ACTIONS, classify_error


@pytest.mark.parametrize("text, code, action", [
    ("ERROR: Unsupported URL: https://example.com", "unsupported_url", None),
    ("ERROR: [youtube] abc: Sign in to confirm you\u2019re not a bot. Use --cookies-from-browser", "sign_in", "enable_cookies"),
    ("ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate", "age_restricted", "enable_cookies"),
    ("ERROR: [youtube] abc: Private video. Sign in if you've been granted access", "unavailable", None),
    ("ERROR: [youtube] abc: Video unavailable", "unavailable", None),
    ("ERROR: The uploader has not made this video available in your country", "geo", "set_proxy"),
    ("WARNING: No supported JavaScript runtime could be found", "no_js_runtime", "open_tools"),
    ("ERROR: Postprocessing: ffprobe and ffmpeg not found. Please install", "no_ffmpeg", "open_tools"),
    ("ERROR: unable to download video data: HTTP Error 403: Forbidden", "ytdlp_outdated", "update_ytdlp"),
    ("ERROR: Requested format is not available", "ytdlp_outdated", "update_ytdlp"),
    ("ERROR: [youtube] abc: The page needs to be reloaded.", "ytdlp_outdated", "update_ytdlp"),
    ("WARNING: [youtube] abc: n challenge solving failed: Some formats may be missing.",
     "ytdlp_outdated", "update_ytdlp"),
    ("ERROR: Unable to download webpage: <urlopen error timed out>", "network", "retry"),
    ("ERROR: [WinError 10054] An existing connection was forcibly closed", "network", "retry"),
    ("ERROR: unable to write data: [Errno 28] No space left on device", "disk_full", None),
    ("ERROR: unable to open for writing: [WinError 5] Access is denied", "permission", None),
])
def test_known_errors(text, code, action):
    error = classify_error(text)
    assert (error.code, error.action) == (code, action)
    assert error.message
    assert ACTIONS.get(code) == action


def test_forbidden_suggests_retry_first():
    # 403 от CDN часто разовый: в живой проверке повтор помогал без обновления.
    forbidden = classify_error("ERROR: unable to download video data: HTTP Error 403: Forbidden")
    assert forbidden.message == "Сайт отклонил загрузку: повторите, а если не поможет, обновите yt-dlp"
    assert classify_error("ERROR: Requested format is not available").message == "YouTube изменил защиту: обновите yt-dlp"


def test_page_reload_suggests_update():
    # Сломанный решатель n challenge: форматы остаются без URL, и yt-dlp просит перезагрузить страницу.
    error = classify_error("ERROR: [youtube] FwaRv5yGJts: The page needs to be reloaded.")
    assert error.code == "ytdlp_outdated"
    assert error.action == "update_ytdlp"
    assert error.message == "YouTube изменил защиту: обновите yt-dlp"


def test_unknown_error_keeps_text():
    error = classify_error("ERROR: [generic] something odd happened")
    assert error.code == "unknown"
    assert error.action == "retry"
    assert "something odd happened" in error.message
    assert not error.message.startswith("ERROR")
