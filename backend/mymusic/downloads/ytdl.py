"""Параметры YoutubeDL: общие из настроек и инструментов, плюс загрузка аудио."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Optional

from musictidy.naming import finalize_component

from ..models import DownloadOptions
from ..settings import SettingsStore
from .models import TagGuess

log = logging.getLogger("mymusic.ytdlp")

FORMAT_SELECTORS = {
    "original": "bestaudio/best",
    "mp3": "bestaudio/best",
    "flac": "bestaudio/best",
    "m4a": "bestaudio[ext=m4a]/bestaudio/best",
    "opus": "bestaudio[acodec=opus]/bestaudio/best",
}
CODECS = {"original": "best", "mp3": "mp3", "m4a": "m4a", "opus": "opus", "flac": "flac"}
CHAPTER_TEMPLATE = "%(section_number)02d - %(section_title)s [%(id)s].%(ext)s"


class YtdlLogger:
    """Логгер для yt-dlp: всё в лог бэкенда, предупреждения запоминаются."""

    def __init__(self) -> None:
        self.warnings: list[str] = []

    def debug(self, message: str) -> None:
        log.debug(message)

    def info(self, message: str) -> None:
        log.info(message)

    def warning(self, message: str) -> None:
        self.warnings.append(message)
        log.warning(message)

    def error(self, message: str) -> None:
        log.error(message)


class YtdlFactory:
    """Собирает общие параметры YoutubeDL из настроек и найденных инструментов."""

    def __init__(self, settings: SettingsStore, tools: Any, ydl_class: Optional[type] = None) -> None:
        self.settings = settings
        self.tools = tools
        self.ydl_class = ydl_class

    def base_params(self) -> dict[str, Any]:
        download = self.settings.get().download
        params: dict[str, Any] = {
            "quiet": True,
            "no_warnings": False,
            "noprogress": True,
            "logger": YtdlLogger(),
            "noplaylist": True,
            "windowsfilenames": True,
            "trim_file_name": 150,
            "socket_timeout": 30,
            "retries": 5,
            "fragment_retries": 10,
            "extractor_retries": 2,
            "consoletitle": False,
        }
        runtimes = self.tools.js_runtimes()
        if runtimes:
            params["js_runtimes"] = runtimes
        ffmpeg = self.tools.ffmpeg_location()
        if ffmpeg:
            params["ffmpeg_location"] = ffmpeg
        if download.cookies_file:
            params["cookiefile"] = download.cookies_file
        elif download.cookies_browser:
            params["cookiesfrombrowser"] = (download.cookies_browser, None, None, None)
        if download.proxy:
            params["proxy"] = download.proxy
        limit = parse_rate(download.rate_limit)
        if limit:
            params["ratelimit"] = limit
        return params

    def create(self, extra: Optional[dict[str, Any]] = None):
        cls = self.ydl_class
        if cls is None:
            from yt_dlp import YoutubeDL

            cls = YoutubeDL
        return cls({**self.base_params(), **(extra or {})})


def parse_rate(text: Optional[str]) -> Optional[int]:
    """Скорость вида 2M или 500K в байтах в секунду."""
    if not text or not text.strip():
        return None
    from yt_dlp.utils import parse_bytes

    return parse_bytes(text.strip())


def file_stem(tags: TagGuess, video_id: Optional[str], fallback: str = "track") -> str:
    """Имя файла во входящих: «Исполнитель - Название [id]», безопасное для Windows."""
    title = (tags.title or "").strip() or fallback
    artist = (tags.artist or "").strip()
    stem = finalize_component(f"{artist} - {title}" if artist else title, max_len=110)
    return f"{stem} [{video_id}]" if video_id else stem


def download_params(
    options: DownloadOptions,
    *,
    home: Path,
    temp: Path,
    stem: str,
    is_youtube: bool,
    sponsorblock: bool,
) -> dict[str, Any]:
    """Параметры загрузки одного трека поверх base_params."""
    use_sponsorblock = sponsorblock and options.sponsorblock and is_youtube
    postprocessors: list[dict[str, Any]] = []
    if use_sponsorblock:
        postprocessors.append({"key": "SponsorBlock", "categories": ["music_offtopic"], "when": "after_filter"})
    extract: dict[str, Any] = {"key": "FFmpegExtractAudio", "preferredcodec": CODECS[options.format]}
    quality = _quality(options)
    if quality:
        extract["preferredquality"] = quality
    postprocessors.append(extract)
    if use_sponsorblock:
        # Как в CLI yt-dlp: ModifyChapters после извлечения аудио.
        postprocessors.append({"key": "ModifyChapters", "remove_sponsor_segments": ["music_offtopic"]})
    # Знак процента в названии иначе стал бы началом поля шаблона yt-dlp.
    outtmpl = {"default": f"{stem.replace('%', '%%')}.%(ext)s"}
    if options.split_chapters:
        postprocessors.append({"key": "FFmpegSplitChapters", "force_keyframes": False})
        outtmpl["chapter"] = CHAPTER_TEMPLATE
    return {
        "format": FORMAT_SELECTORS[options.format],
        "paths": {"home": str(home), "temp": str(temp)},
        "outtmpl": outtmpl,
        "writethumbnail": True,
        "postprocessors": postprocessors,
        "continuedl": True,
        "overwrites": False,
    }


def _quality(options: DownloadOptions) -> Optional[str]:
    if options.format == "mp3":
        return "0" if options.mp3_quality == "v0" else "320"
    if options.format == "m4a":
        return "256"
    if options.format == "opus":
        return "160"
    return None
