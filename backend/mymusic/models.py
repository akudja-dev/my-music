"""Модели, общие для нескольких частей бэкенда."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict

AudioFormat = Literal["original", "mp3", "m4a", "opus", "flac"]


class DownloadOptions(BaseModel):
    """Как качать: формат, качество, обработка. Сеть и cookies в общих настройках."""

    model_config = ConfigDict(extra="forbid")

    format: AudioFormat = "original"
    mp3_quality: Literal["320", "v0"] = "320"
    sponsorblock: bool = True
    split_chapters: bool = False
