"""Поиск и установка внешних программ."""

from __future__ import annotations

import zipfile
from pathlib import Path

import pytest

from mymusic.db import Database
from mymusic.events import EventBus
from mymusic.settings import Settings, SettingsStore
from mymusic.tools.install import InstallError, extract
from mymusic.tools.locate import find_ffmpeg, find_fpcalc, find_js_runtime
from mymusic.tools.process import run_text
from mymusic.tools.service import ToolsService


def touch(path: Path) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"exe")
    return str(path)


def nothing(name):
    return None


def make_zip(path: Path, members: dict[str, bytes]) -> None:
    with zipfile.ZipFile(path, "w") as archive:
        for name, data in members.items():
            archive.writestr(name, data)


def test_run_text_returns_first_line():
    import sys

    assert run_text([sys.executable, "-c", "print(); print('hello')"]) == "hello"
    assert run_text(["definitely-not-a-program-xyz"]) is None


class TestFfmpeg:
    def test_settings_path_wins(self, tmp_path):
        configured = touch(tmp_path / "custom" / "ffmpeg.exe")
        touch(tmp_path / "custom" / "ffprobe.exe")
        touch(tmp_path / "tools" / "ffmpeg" / "bin" / "ffmpeg.exe")
        status = find_ffmpeg(configured, tmp_path / "tools", nothing,
                             lambda cmd: "ffmpeg version 7.1-full_build Copyright")
        assert (status.found, status.path, status.source) == (True, configured, "settings")
        assert status.version == "7.1-full_build"
        assert status.detail is None

    def test_tools_dir_then_path(self, tmp_path):
        touch(tmp_path / "tools" / "ffmpeg" / "bin" / "ffmpeg.exe")
        status = find_ffmpeg(None, tmp_path / "tools", nothing, lambda cmd: None)
        assert status.source == "tools"
        assert status.detail == "рядом нет ffprobe"
        on_path = touch(tmp_path / "sys" / "ffmpeg.exe")
        status = find_ffmpeg(None, tmp_path / "empty", lambda name: on_path, lambda cmd: None)
        assert status.source == "path"

    def test_not_found(self, tmp_path):
        assert find_ffmpeg(None, tmp_path, nothing, lambda cmd: None).found is False


class TestJsRuntime:
    def test_node_from_path(self, tmp_path):
        node = touch(tmp_path / "node.exe")
        status = find_js_runtime(None, None, tmp_path / "tools",
                                 lambda name: node if name == "node" else None,
                                 lambda cmd: "v22.19.0")
        assert (status.detail, status.version, status.source) == ("node", "22.19.0", "path")

    def test_local_deno_preferred(self, tmp_path):
        node = touch(tmp_path / "node.exe")
        touch(tmp_path / "tools" / "deno" / "deno.exe")
        status = find_js_runtime(None, None, tmp_path / "tools",
                                 lambda name: node if name == "node" else None,
                                 lambda cmd: "deno 2.4.0 (stable)")
        assert (status.detail, status.source, status.version) == ("deno", "tools", "2.4.0")

    def test_preferred_runtime(self, tmp_path):
        found = {"node": touch(tmp_path / "node.exe"), "bun": touch(tmp_path / "bun.exe")}
        status = find_js_runtime("bun", None, tmp_path / "tools", found.get, lambda cmd: "1.2.3")
        assert status.detail == "bun"

    def test_configured_path(self, tmp_path):
        custom = touch(tmp_path / "x" / "node.exe")
        status = find_js_runtime(None, custom, tmp_path / "tools", nothing, lambda cmd: "v20.0.0")
        assert (status.detail, status.source) == ("node", "settings")

    def test_nothing(self, tmp_path):
        assert find_js_runtime(None, None, tmp_path, nothing, lambda cmd: None).found is False


def test_fpcalc_from_music_files_app(tmp_path):
    legacy = tmp_path / "legacy"
    touch(legacy / "fpcalc.exe")
    status = find_fpcalc(None, tmp_path / "tools", [legacy], nothing, lambda cmd: "fpcalc version 1.5.1")
    assert (status.source, status.version) == ("music-files-app", "1.5.1")


class TestExtract:
    def test_by_basename(self, tmp_path):
        archive = tmp_path / "a.zip"
        make_zip(archive, {"pkg/bin/ffmpeg.exe": b"f", "pkg/bin/ffprobe.exe": b"p", "pkg/doc.txt": b"d"})
        found = extract(archive, {"ffmpeg.exe": tmp_path / "o" / "ffmpeg.exe",
                                  "ffprobe.exe": tmp_path / "o" / "ffprobe.exe"})
        assert len(found) == 2
        assert (tmp_path / "o" / "ffmpeg.exe").read_bytes() == b"f"

    def test_missing_member(self, tmp_path):
        archive = tmp_path / "a.zip"
        make_zip(archive, {"x.txt": b"x"})
        with pytest.raises(InstallError):
            extract(archive, {"deno.exe": tmp_path / "deno.exe"})


class TestService:
    def make(self, paths, tmp_path, downloader, version="deno 2.4.0"):
        db = Database(tmp_path / "app.db")
        settings = SettingsStore(db, defaults_factory=Settings)
        bus = EventBus()
        events = []
        bus.add_listener(events.append)
        service = ToolsService(paths, settings, bus, which=nothing,
                               version_of=lambda cmd: version, downloader=downloader)
        return service, settings, events

    def test_install_deno(self, paths, tmp_path):
        def fake_download(url, dest, progress):
            make_zip(dest, {"deno-x/deno.exe": b"deno"})
            progress(4, 4)
            return dest

        service, _, events = self.make(paths, tmp_path, fake_download)
        thread = service.install("js_runtime")
        thread.join(5)
        assert (paths.tools / "deno" / "deno.exe").read_bytes() == b"deno"
        assert events[-1]["data"]["state"] == "done"
        assert service.js_runtimes() == {"deno": {"path": str(paths.tools / "deno" / "deno.exe")}}
        assert not list(paths.tools.glob("*.zip"))
        assert service.installing() == set()

    def test_install_error_reported(self, paths, tmp_path):
        def failing(url, dest, progress):
            raise InstallError("нет сети")

        service, _, events = self.make(paths, tmp_path, failing)
        service.install("ffmpeg").join(5)
        assert events[-1]["data"] == {"name": "ffmpeg", "state": "error", "message": "нет сети"}

    def test_settings_path_used(self, paths, tmp_path):
        service, settings, _ = self.make(paths, tmp_path, None, version="ffmpeg version 7.1")
        ffmpeg = touch(tmp_path / "ff" / "ffmpeg.exe")
        settings.update({"tools": {"ffmpeg_path": ffmpeg}})
        assert service.ffmpeg_location() == str(tmp_path / "ff")

    def test_unknown_tool(self, paths, tmp_path):
        service, _, _ = self.make(paths, tmp_path, None)
        with pytest.raises(KeyError):
            service.install("nope")
