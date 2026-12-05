"""API организации."""

from __future__ import annotations

import json

import pytest
from fakes import wait_until
from organize_fakes import PF, TitleIdentifier, engine_factory, put_audio, release

from musictidy.models import TagSet

QUIET = {"embed_covers": False, "save_cover_file": False, "artist_image": False,
         "use_lastfm": False, "use_fingerprint": False}


@pytest.fixture()
def lib(client, ctx, tmp_path):
    root = tmp_path / "Music"
    root.mkdir()
    assert client.put("/api/settings", json={"library": {"root": str(root)}, "organize": QUIET}).status_code == 200
    fake = TitleIdentifier({"Dogs": [release("r1")],
                            "Pigs": [release("r2", score=0.7, track_title="Pigs")]})
    ctx.organizer.engine_factory = engine_factory(fake)
    return root


def make_job(ctx, path, title):
    ctx.jobs.insert({"id": "job1", "created_at": "t", "updated_at": "t", "source_url": "s", "title": title,
                     "subtitle": None, "thumbnail": None, "kind": "single", "mode": "tracks", "options": "{}",
                     "album": None, "folder": "", "state": "done"},
                    [{"id": "i1", "job_id": "job1", "idx": 1, "url": "u", "tags": json.dumps({"title": title}),
                      "state": "done", "file_path": str(path)}])
    ctx.organizer.enqueue_job("job1").result(10)


def test_decision_flow(client, ctx, lib, silence_files):
    path = put_audio(silence_files["mp3"], lib / "_inbox", "p.mp3", TagSet(title="Pigs", artist=PF))
    make_job(ctx, path, "Pigs")
    decisions = client.get("/api/organize/decisions").json()
    assert len(decisions) == 1
    group_id = decisions[0]["group_id"]
    detail = client.get(f"/api/organize/decisions/{group_id}").json()
    assert detail["alternatives"][0]["release_id"] == "r2"
    resolved = client.post(f"/api/organize/decisions/{group_id}/resolve", json={"kind": "release", "value": "r2"})
    assert resolved.status_code == 200 and resolved.json()["group"]["status"] == "chosen"
    assert client.post(f"/api/organize/decisions/{group_id}/resolve", json={"kind": "skip"}).status_code == 404
    assert client.get("/api/jobs/job1").json()["organize_state"] == "done"


def test_inbox_endpoints(client, ctx, lib, silence_files, monkeypatch):
    import send2trash

    keep = put_audio(silence_files["mp3"], lib / "_inbox", "keep.mp3", TagSet(title="Song", artist="Band"))
    drop = put_audio(silence_files["mp3"], lib / "_inbox", "drop.mp3", TagSet(title="Junk"))
    names = sorted(item["name"] for item in client.get("/api/organize/inbox").json())
    assert names == ["drop.mp3", "keep.mp3"]
    accepted = client.post("/api/organize/inbox/accept", json={"paths": [str(keep)]}).json()
    assert accepted["moved"] == 1
    trashed = []
    monkeypatch.setattr(send2trash, "send2trash", trashed.append)
    assert client.post("/api/organize/inbox/trash", json={"paths": [str(drop)]}).json() == {"trashed": 1}
    outside = client.post("/api/organize/inbox/trash", json={"paths": [str(lib / "x.mp3")]})
    assert outside.status_code == 422
    assert client.post("/api/organize/inbox/reidentify", json={"paths": [str(drop)], "mode": "normal"}).status_code == 202


def test_inbox_assign(client, ctx, lib, silence_files):
    mbid = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
    fake = TitleIdentifier()
    fake.fetched[mbid] = release(mbid, "Meddle", track_title="Echoes", date="1971")
    ctx.organizer.engine_factory = engine_factory(fake)
    path = put_audio(silence_files["mp3"], lib / "_inbox", "e.mp3", TagSet(title="Echoes", artist=PF))
    bad = client.post("/api/organize/inbox/assign", json={"paths": [str(path)], "release": "Meddle"})
    assert bad.status_code == 422
    assigned = client.post("/api/organize/inbox/assign", json={"paths": [str(path)], "release": mbid}).json()
    assert assigned["moved"] == 1 and assigned["errors"] == [] and assigned["journal"]
    assert (lib / PF / "Meddle (1971)" / "01 - Echoes.mp3").exists()


def test_runs_endpoints(client, ctx, lib, silence_files):
    old = lib / "Old"
    put_audio(silence_files["mp3"], old, "dogs.mp3", TagSet(title="Dogs", artist=PF, album="A1"))
    run = client.post("/api/organize/runs", json={"root": str(old)}).json()
    assert [item["id"] for item in client.get("/api/organize/runs").json()] == [run["id"]]
    assert wait_until(lambda: client.get(f"/api/organize/runs/{run['id']}").json()["state"] == "ready", 10)
    groups = client.get(f"/api/organize/runs/{run['id']}").json()["groups"]
    applied = client.post(f"/api/organize/runs/{run['id']}/apply", json={"group_ids": [groups[0]["group_id"]]}).json()
    assert applied["files_moved"] == 1
    assert client.post(f"/api/organize/runs/{run['id']}/cancel").json()["state"] == "ready"
    assert client.delete(f"/api/organize/runs/{run['id']}").status_code == 204
    assert client.get("/api/organize/runs").json() == []
    assert client.get(f"/api/organize/runs/{run['id']}").status_code == 404
    assert client.post("/api/organize/runs", json={"root": str(lib / "missing")}).status_code == 422


def test_journals_and_undo(client, ctx, lib, silence_files):
    path = put_audio(silence_files["mp3"], lib / "_inbox", "d.mp3", TagSet(title="Dogs", artist=PF))
    make_job(ctx, path, "Dogs")
    journals = client.get("/api/organize/journals").json()
    assert len(journals) == 1
    name = journals[0]["name"]
    assert client.get(f"/api/organize/journals/{name}").json()["entries"]
    preview = client.post(f"/api/organize/journals/{name}/undo", json={"dry_run": True}).json()
    assert preview["moves"] == 1
    client.post(f"/api/organize/journals/{name}/undo", json={"dry_run": False})
    assert path.exists()
    assert client.get("/api/organize/journals/nope.jsonl").status_code == 404


def test_misc(client, ctx, lib):
    assert client.post("/api/organize/choices/clear").json() == {"removed": 0}
    assert client.get("/api/organize/check").json() == []
    assert client.post("/api/organize/predict", json={"probe_id": "missing"}).status_code == 404


def test_requires_library(client):
    assert client.get("/api/organize/inbox").status_code == 409
