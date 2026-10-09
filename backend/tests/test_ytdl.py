"""Параметры YoutubeDL."""

from __future__ import annotations

from pathlib import Path

import pytest

from mymusic.db import Database
from mymusic.downloads.models import TagGuess
from mymusic.downloads.ytdl import YtdlFactory, download_params, file_stem, parse_rate
from mymusic.models import DownloadOptions
from mymusic.settings import Settings, SettingsStore


class FakeTools:
    def __init__(self, runtimes=None, ffmpeg=None):
        self.runtimes = runtimes or {}
        self.ffmpeg = ffmpeg

    def js_runtimes(self):
        return self.runtimes

    def ffmpeg_location(self):
        return self.ffmpeg


@pytest.fixture()
def settings(tmp_path):
    db = Database(tmp_path / "app.db")
    yield SettingsStore(db, defaults_factory=Settings)
    db.close()


def test_base_params_defaults(settings):
    params = YtdlFactory(settings, FakeTools()).base_params()
    assert params["quiet"] is True
    assert params["noplaylist"] is True
    assert params["windowsfilenames"] is True
    assert "js_runtimes" not in params
    assert "cookiesfrombrowser" not in params


def test_base_params_from_settings_and_tools(settings):
    settings.update({"download": {"cookies_browser": "firefox", "proxy": "socks5://127.0.0.1:9050",
                                  "rate_limit": "2M"}})
    tools = FakeTools({"node": {"path": "C:/node.exe"}}, "C:/ffmpeg/bin")
    params = YtdlFactory(settings, tools).base_params()
    assert params["cookiesfrombrowser"] == ("firefox", None, None, None)
    assert params["proxy"] == "socks5://127.0.0.1:9050"
    assert params["ratelimit"] == 2 * 1024 * 1024
    assert params["js_runtimes"] == {"node": {"path": "C:/node.exe"}}
    assert params["ffmpeg_location"] == "C:/ffmpeg/bin"


def test_cookie_file_wins_over_browser(settings):
    settings.update({"download": {"cookies_browser": "firefox", "cookies_file": "C:/cookies.txt"}})
    params = YtdlFactory(settings, FakeTools()).base_params()
    assert params["cookiefile"] == "C:/cookies.txt"
    assert "cookiesfrombrowser" not in params


def test_create_uses_ydl_class(settings):
    class Recorder:
        def __init__(self, params):
            self.params = params

    factory = YtdlFactory(settings, FakeTools(), ydl_class=Recorder)
    ydl = factory.create({"skip_download": True})
    assert ydl.params["skip_download"] is True
    assert ydl.params["quiet"] is True


def test_parse_rate():
    assert parse_rate("500K") == 500 * 1024
    assert parse_rate("") is None
    assert parse_rate(None) is None


def test_file_stem():
    assert file_stem(TagGuess(artist="AC/DC", title="Thunderstruck"), "abc") == "AC-DC - Thunderstruck [abc]"
    assert file_stem(TagGuess(title="Solo"), "x1") == "Solo [x1]"
    assert file_stem(TagGuess(), None, "fallback") == "fallback"


def kwargs(**extra):
    base = {"home": Path("C:/inbox"), "temp": Path("C:/inbox/.tmp"), "stem": "A - B [id]",
            "is_youtube": True, "sponsorblock": True}
    base.update(extra)
    return base


def keys(params):
    return [pp["key"] for pp in params["postprocessors"]]


def test_original_keeps_codec_and_uses_sponsorblock():
    params = download_params(DownloadOptions(), **kwargs())
    assert params["format"] == "bestaudio/best"
    assert keys(params) == ["SponsorBlock", "FFmpegExtractAudio", "ModifyChapters"]
    extract = params["postprocessors"][1]
    assert extract["preferredcodec"] == "best"
    assert "preferredquality" not in extract
    assert params["postprocessors"][0]["categories"] == ["music_offtopic"]
    assert params["outtmpl"] == {"default": "A - B [id].%(ext)s"}
    assert params["paths"] == {"home": str(Path("C:/inbox")), "temp": str(Path("C:/inbox/.tmp"))}
    assert params["writethumbnail"] is True


def test_mp3_qualities():
    cbr = download_params(DownloadOptions(format="mp3"), **kwargs())["postprocessors"][1]
    vbr = download_params(DownloadOptions(format="mp3", mp3_quality="v0"), **kwargs())["postprocessors"][1]
    assert (cbr["preferredcodec"], cbr["preferredquality"]) == ("mp3", "320")
    assert vbr["preferredquality"] == "0"


def test_m4a_prefers_native_stream():
    params = download_params(DownloadOptions(format="m4a"), **kwargs())
    assert params["format"].startswith("bestaudio[ext=m4a]")


def test_sponsorblock_only_for_youtube():
    assert keys(download_params(DownloadOptions(), **kwargs(is_youtube=False))) == ["FFmpegExtractAudio"]
    assert keys(download_params(DownloadOptions(sponsorblock=False), **kwargs())) == ["FFmpegExtractAudio"]
    assert keys(download_params(DownloadOptions(), **kwargs(sponsorblock=False))) == ["FFmpegExtractAudio"]


def test_split_chapters():
    params = download_params(DownloadOptions(split_chapters=True), **kwargs(is_youtube=False))
    assert keys(params)[-1] == "FFmpegSplitChapters"
    assert "%(section_number)02d" in params["outtmpl"]["chapter"]


def test_percent_in_stem_is_escaped():
    params = download_params(DownloadOptions(), **kwargs(stem="100% Pure Love [id]"))
    assert params["outtmpl"]["default"] == "100%% Pure Love [id].%(ext)s"
