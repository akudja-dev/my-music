"""API медиатеки: настройка папки, состояние индекса, сверка превью."""

from __future__ import annotations

from organize_fakes import put_audio

from musictidy.models import TagSet
from mymusic.downloads.models import Entry, ProbeResult, TagGuess


def probe(ctx) -> ProbeResult:
    entries = [
        Entry(id="e1", url="u1", extractor="Youtube", title="Beverly Hills",
              tags=TagGuess(title="Beverly Hills", artist="Zivert")),
        Entry(id="e2", url="u2", extractor="Youtube", title="Life", tags=TagGuess(title="Life", artist="Zivert")),
        Entry(id="e3", url="u3", extractor="Youtube", title="Gone", available=False,
              tags=TagGuess(title="Beverly Hills", artist="Zivert")),
    ]
    return ctx.prober.remember(ProbeResult(probe_id="p1", kind="playlist", source_url="s", extractor="Youtube",
                                           title="Vinyl #2", entries=entries,
                                           album=TagGuess(album="Vinyl #2", albumartist="Zivert")))


def test_collection_flow(client, ctx, tmp_path, silence_files):
    assert client.get("/api/collection").json()["state"] == "off"
    music, nas = tmp_path / "Music", tmp_path / "NAS"
    music.mkdir()
    put_audio(silence_files["mp3"], nas / "Zivert" / "Vinyl #2 (2021)", "03 - Beverly Hills.mp3",
              TagSet(title="Beverly Hills", artist="Zivert", album="Vinyl #2"))
    response = client.put("/api/settings", json={"library": {"root": str(music), "collection": f"{nas}\\"}})
    assert response.status_code == 200 and response.json()["library"]["collection"] == str(nas)
    assert ctx.collection.wait_idle()
    status = client.get("/api/collection").json()
    assert status["state"] == "ready" and status["tracks"] == 1 and status["root"] == str(nas)

    probe(ctx)
    check = client.post("/api/collection/check", json={"probe_id": "p1", "mode": "album"}).json()
    assert [(item["entry_id"], item["same_album"]) for item in check["duplicates"]] == [("e1", True)]
    tracks = client.post("/api/collection/check", json={"probe_id": "p1", "mode": "tracks"}).json()
    assert [(item["entry_id"], item["same_album"]) for item in tracks["duplicates"]] == [("e1", False)]
    only_life = client.post("/api/collection/check", json={"probe_id": "p1", "entry_ids": ["e2"]}).json()
    assert only_life["duplicates"] == []
    assert client.post("/api/collection/check", json={"probe_id": "nope"}).status_code == 404
    assert client.post("/api/collection/rescan").status_code == 200


def test_collection_setting_validation(client, tmp_path):
    music = tmp_path / "Music"
    music.mkdir()
    relative = client.put("/api/settings", json={"library": {"root": str(music), "collection": "Music"}})
    assert relative.status_code == 422
    inside = client.put("/api/settings", json={"library": {"root": str(music),
                                                           "collection": str(music / "_inbox" / "x")}})
    assert inside.status_code == 422
    offline = client.put("/api/settings", json={"library": {"root": str(music),
                                                            "collection": str(tmp_path / "offline")}})
    # Сетевой диск может быть выключен в момент настройки: путь сохраняется всё равно.
    assert offline.status_code == 200
