"""API загрузки: превью, поиск, задания, история, файлы, прослушивание."""

from __future__ import annotations

import copy

from fakes import FakeYTMusicClient, fake_download, make_fake_ydl, probe_or_download, wait_until

URL = "https://www.youtube.com/watch?v=vid00000001"
INFO = {
    "id": "vid00000001", "extractor_key": "Youtube", "webpage_url": URL,
    "title": "Band - Song (Official Video)", "uploader": "Band", "duration": 200,
    "formats": [{"format_id": "251", "vcodec": "none", "acodec": "opus", "abr": 130, "protocol": "https",
                 "url": "https://media/251", "ext": "webm"}],
}


def setup_library(client, tmp_path):
    root = tmp_path / "Music"
    root.mkdir()
    assert client.put("/api/settings", json={"library": {"root": str(root)}}).status_code == 200
    return root


def use_ydl(ctx, mapping):
    ctx.ytdl.ydl_class = make_fake_ydl(mapping)


def use_ytmusic(ctx, client):
    ctx.ytmusic._client = client


def test_probe_and_get(client, ctx):
    use_ydl(ctx, {URL: INFO})
    body = client.post("/api/probe", json={"url": URL}).json()
    assert body["kind"] == "single"
    assert body["entries"][0]["tags"]["artist"] == "Band"
    assert client.get(f"/api/probe/{body['probe_id']}").json()["probe_id"] == body["probe_id"]
    assert client.get("/api/probe/missing").status_code == 404


def test_probe_error_detail(client, ctx):
    use_ydl(ctx, {})
    response = client.post("/api/probe", json={"url": "https://example.com/x"})
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "unsupported_url"


def test_search(client, ctx):
    use_ytmusic(ctx, FakeYTMusicClient(songs=[{"videoId": "s1", "title": "Song", "artists": [{"name": "A"}]}]))
    body = client.post("/api/search", json={"query": "song", "source": "ytmusic_songs"}).json()
    assert body["items"][0]["url"] == "https://www.youtube.com/watch?v=s1"


def test_job_lifecycle_and_history(client, ctx, tmp_path, silence_files):
    root = setup_library(client, tmp_path)
    use_ydl(ctx, {URL: probe_or_download(INFO, fake_download(silence_files["mp3"], "vid00000001"))})
    probe = client.post("/api/probe", json={"url": URL}).json()
    response = client.post("/api/jobs", json={"probe_id": probe["probe_id"], "entry_ids": ["vid00000001"]})
    assert response.status_code == 201
    job_id = response.json()["id"]
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "done")
    assert [job["id"] for job in client.get("/api/jobs").json()] == [job_id]
    history = client.get("/api/history").json()
    assert history[0]["title"] == "Song" and history[0]["exists"] is True
    path = history[0]["path"]
    assert path.startswith(str(root))

    audio = client.get("/api/files/audio", params={"path": path})
    assert audio.status_code == 200
    assert audio.content == (root / "_inbox" / "Band - Song [vid00000001].mp3").read_bytes()
    cover = client.get("/api/covers/file", params={"path": path})
    assert cover.status_code == 200 and cover.headers["content-type"] == "image/jpeg"

    assert client.delete(f"/api/jobs/{job_id}").status_code == 204
    assert client.get("/api/jobs").json() == []
    assert client.get(f"/api/jobs/{job_id}").status_code == 404
    assert [entry["path"] for entry in client.get("/api/history").json()] == [path]


def test_files_are_restricted(client, ctx, tmp_path):
    setup_library(client, tmp_path)
    outside = tmp_path / "secret.mp3"
    outside.write_bytes(b"x")
    assert client.get("/api/files/audio", params={"path": str(outside)}).status_code == 403
    text = tmp_path / "Music" / "notes.txt"
    text.write_text("x")
    assert client.get("/api/files/audio", params={"path": str(text)}).status_code == 403
    missing = tmp_path / "Music" / "nope.mp3"
    assert client.get("/api/files/audio", params={"path": str(missing)}).status_code == 404


def test_collection_files_are_served(client, ctx, tmp_path, silence_files):
    # Разобранное уезжает в медиатеку, часто на сетевой диск вне root: плеер играет final_path.
    setup_library(client, tmp_path)
    collection = tmp_path / "NAS"
    (collection / "Band").mkdir(parents=True)
    track = collection / "Band" / "Band - Song.mp3"
    track.write_bytes(silence_files["mp3"].read_bytes())
    assert client.put("/api/settings", json={"library": {"collection": str(collection)}}).status_code == 200
    audio = client.get("/api/files/audio", params={"path": str(track)})
    assert audio.status_code == 200 and audio.content == track.read_bytes()
    assert client.get("/api/covers/file", params={"path": str(track)}).status_code in (200, 404)
    outside = tmp_path / "other.mp3"
    outside.write_bytes(b"x")
    assert client.get("/api/files/audio", params={"path": str(outside)}).status_code == 403


def test_create_job_errors(client, ctx, tmp_path):
    use_ydl(ctx, {URL: INFO})
    probe = client.post("/api/probe", json={"url": URL}).json()
    request = {"probe_id": probe["probe_id"], "entry_ids": ["vid00000001"]}
    assert client.post("/api/jobs", json=request).status_code == 409
    setup_library(client, tmp_path)
    assert client.post("/api/jobs", json={**request, "probe_id": "gone"}).status_code == 404
    assert client.post("/api/jobs", json={**request, "entry_ids": ["nope"]}).status_code == 422


def test_job_actions_and_delete(client, ctx, tmp_path, silence_files):
    import threading

    setup_library(client, tmp_path)
    release = threading.Event()
    use_ydl(ctx, {URL: probe_or_download(INFO, fake_download(silence_files["mp3"], "vid00000001", wait=release))})
    probe = client.post("/api/probe", json={"url": URL}).json()
    job_id = client.post("/api/jobs", json={"probe_id": probe["probe_id"], "entry_ids": ["vid00000001"]}).json()["id"]
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "running")
    assert client.delete(f"/api/jobs/{job_id}").status_code == 409
    client.post(f"/api/jobs/{job_id}/pause")
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "paused")
    release.set()
    client.post(f"/api/jobs/{job_id}/cancel")
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "canceled")
    assert client.post(f"/api/jobs/{job_id}/explode").status_code == 404
    assert client.post("/api/jobs/clear-finished").json() == {"removed": 1}
    assert client.get(f"/api/jobs/{job_id}").status_code == 404


def test_preview_proxy_passes_range(client, ctx):
    use_ydl(ctx, {URL: INFO})
    probe = client.post("/api/probe", json={"url": URL}).json()
    seen = {}

    class Upstream:
        status_code = 206
        headers = {"Content-Length": "3", "Content-Range": "bytes 0-2/100", "Content-Type": "video/webm"}

        def iter_content(self, size):
            yield b"abc"

        def close(self):
            seen["closed"] = True

    class Session:
        def get(self, url, headers=None, stream=False, timeout=None, proxies=None):
            seen["url"], seen["headers"], seen["proxies"] = url, headers, proxies
            return Upstream()

    ctx.preview.session = Session()
    ctx.settings.update({"download": {"proxy": "socks5://127.0.0.1:1080"}})
    response = client.get(f"/api/preview/{probe['probe_id']}/vid00000001/audio", headers={"Range": "bytes=0-2"})
    assert response.status_code == 206
    assert response.content == b"abc"
    assert response.headers["content-range"] == "bytes 0-2/100"
    assert response.headers["content-type"].startswith("audio/webm")
    assert seen["url"] == "https://media/251" and seen["headers"]["Range"] == "bytes=0-2"
    assert seen["proxies"] == {"http": "socks5://127.0.0.1:1080", "https": "socks5://127.0.0.1:1080"}
    assert seen.get("closed") is True


def test_youtube_check(client, ctx):
    use_ytmusic(ctx, FakeYTMusicClient(songs=[{"videoId": "vid00000001", "title": "S", "artists": []}]))
    use_ydl(ctx, {URL: copy.deepcopy(INFO)})
    assert client.post("/api/youtube/check").json()["ok"] is True
