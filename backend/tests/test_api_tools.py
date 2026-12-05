"""API инструментов и обновления yt-dlp."""

from __future__ import annotations

import threading
import zipfile

import requests
from fakes import FakePyPI, make_wheel

from mymusic.ytdlp_runtime import RuntimePackages


def test_tools_listing(client):
    body = client.get("/api/tools").json()
    assert [tool["name"] for tool in body["tools"]] == ["ffmpeg", "js_runtime", "fpcalc"]
    assert body["installing"] == []
    assert "version" in body["ytdlp"]


def test_install_unknown(client):
    assert client.post("/api/tools/nope/install").status_code == 404


def test_install_starts(client, ctx):
    def fake_download(url, dest, progress):
        with zipfile.ZipFile(dest, "w") as archive:
            archive.writestr("deno.exe", b"deno")
        return dest

    done = threading.Event()
    ctx.bus.add_listener(
        lambda m: done.set() if m["type"] == "tool_install" and m["data"]["state"] == "done" else None
    )
    ctx.tools.downloader = fake_download
    response = client.post("/api/tools/js_runtime/install")
    assert response.status_code == 202
    assert response.json() == {"started": True}
    assert done.wait(5)


def fake_runtime(ctx) -> FakePyPI:
    fake = FakePyPI({
        "yt-dlp": {"2099.1.1": make_wheel("yt-dlp", "2099.1.1")},
        "yt-dlp-ejs": {"0.9.0": make_wheel("yt-dlp-ejs", "0.9.0")},
    })
    ctx.runtime = RuntimePackages(ctx.paths.packages, fetch_json=fake.fetch_json, fetch_bytes=fake.fetch_bytes)
    return fake


def test_ytdlp_check_and_update(client, ctx):
    fake_runtime(ctx)
    body = client.post("/api/tools/ytdlp/check").json()
    assert body["latest"] == "2099.1.1"
    assert body["available"] is True
    assert client.get("/api/settings").json()["tools"]["ytdlp_last_check"]

    done = threading.Event()
    ctx.bus.add_listener(
        lambda m: done.set() if m["type"] == "ytdlp_update" and m["data"]["state"] == "done" else None
    )
    assert client.post("/api/tools/ytdlp/update").status_code == 202
    assert done.wait(5)
    assert ctx.runtime.pointer()["versions"]["yt-dlp"] == "2099.1.1"
    assert client.get("/api/tools").json()["ytdlp"]["pending_restart"] is True


def test_ytdlp_update_refuses_parallel_run(client, ctx):
    fake_runtime(ctx)
    # Обновление уже идёт: второй POST не должен запускать ещё один поток.
    assert ctx.runtime.begin_update() is True
    try:
        response = client.post("/api/tools/ytdlp/update")
        assert response.status_code == 202
        assert response.json() == {"started": False}
    finally:
        ctx.runtime.end_update()
    assert client.post("/api/tools/ytdlp/update").json() == {"started": True}


def test_ytdlp_check_network_error(client, ctx):
    def offline(url):
        raise requests.ConnectionError("offline")

    ctx.runtime = RuntimePackages(ctx.paths.packages, fetch_json=offline, fetch_bytes=offline)
    assert client.post("/api/tools/ytdlp/check").status_code == 502
