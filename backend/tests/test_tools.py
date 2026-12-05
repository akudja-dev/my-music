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


class TestDownload:
    """Целостность загрузки: адрес только официальный, хэш издателя сверяется."""

    def response(self, body=b"zip", status=200, text=""):
        class Response:
            status_code = status
            headers = {"Content-Length": str(len(body))}

            def __init__(self):
                self.text = text

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def iter_content(self, size):
                yield body

        return Response()

    def patch(self, monkeypatch, body=b"zip", digest=None, sidecar_status=200):
        import mymusic.tools.install as module

        def get(url, **kwargs):
            if url.endswith(".sha256sum"):
                text = f"{digest}  deno.zip" if digest else ""
                return self.response(status=sidecar_status, text=text)
            return self.response(body=body)

        monkeypatch.setattr(module.requests, "get", get)

    def test_rejects_untrusted_url(self, tmp_path):
        from mymusic.tools.install import InstallError, download

        for url in ("http://github.com/denoland/deno/x.zip", "https://evil.example/x.zip"):
            with pytest.raises(InstallError):
                download(url, tmp_path / "x.zip")

    def test_checksum_mismatch_rejected(self, tmp_path, monkeypatch):
        from mymusic.tools.install import InstallError, download

        self.patch(monkeypatch, body=b"payload", digest="0" * 64)
        dest = tmp_path / "deno.zip"
        with pytest.raises(InstallError, match="контрольная сумма"):
            download("https://github.com/denoland/deno/x.zip", dest)
        assert not dest.exists()
        assert not list(tmp_path.glob("*.part"))

    def test_checksum_match_accepted(self, tmp_path, monkeypatch):
        import hashlib

        from mymusic.tools.install import download

        body = b"payload"
        self.patch(monkeypatch, body=body, digest=hashlib.sha256(body).hexdigest())
        dest = tmp_path / "deno.zip"
        assert download("https://github.com/denoland/deno/x.zip", dest) == dest
        assert dest.read_bytes() == body

    def test_without_sidecar_still_downloads(self, tmp_path, monkeypatch):
        from mymusic.tools.install import download

        self.patch(monkeypatch, body=b"ffmpeg", sidecar_status=404)
        dest = tmp_path / "ffmpeg.zip"
        assert download("https://github.com/yt-dlp/FFmpeg-Builds/x.zip", dest) == dest
        assert dest.read_bytes() == b"ffmpeg"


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

    def test_status_is_cached(self, paths, tmp_path):
        calls = []

        def version_of(cmd):
            calls.append(cmd[0])
            return "ffmpeg version 7.1"

        db = Database(tmp_path / "app.db")
        settings = SettingsStore(db, defaults_factory=Settings)
        service = ToolsService(paths, settings, EventBus(), which=nothing, version_of=version_of)
        touch(paths.tools / "ffmpeg" / "bin" / "ffmpeg.exe")
        first = service.status("ffmpeg")
        for _ in range(5):
            assert service.status("ffmpeg") == first
        # Запуск процесса ради версии дорогой: на каждое создание YoutubeDL его не делаем.
        assert len(calls) == 1
        service.invalidate()
        service.status("ffmpeg")
        assert len(calls) == 2

    def test_settings_change_busts_cache(self, paths, tmp_path):
        db = Database(tmp_path / "app.db")
        settings = SettingsStore(db, defaults_factory=Settings)
        service = ToolsService(paths, settings, EventBus(), which=nothing,
                               version_of=lambda cmd: "ffmpeg version 7.1")
        assert service.status("ffmpeg").found is False
        custom = touch(tmp_path / "ff" / "ffmpeg.exe")
        settings.update({"tools": {"ffmpeg_path": custom}})
        assert service.status("ffmpeg").path == custom

    def test_install_refreshes_status(self, paths, tmp_path):
        def fake_download(url, dest, progress):
            make_zip(dest, {"deno-x/deno.exe": b"deno"})
            return dest

        service, _, _ = self.make(paths, tmp_path, fake_download)
        assert service.js_runtimes() == {}
        service.install("js_runtime").join(5)
        assert service.js_runtimes() == {"deno": {"path": str(paths.tools / "deno" / "deno.exe")}}
