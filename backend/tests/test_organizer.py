"""Сервис организации: задания загрузки, решения, входящие, журнал, прогноз."""

from __future__ import annotations

import json
import os
from pathlib import Path
from types import SimpleNamespace

import pytest
from organize_fakes import PF, TitleIdentifier, engine_factory, put_audio, release

from musictidy.models import TagSet
from mymusic.db import Database
from mymusic.downloads.models import Entry, ProbeResult, TagGuess
from mymusic.downloads.store import JobStore
from mymusic.events import EventBus
from mymusic.keystore import MemorySecretStore
from mymusic.organize.dto import ChoiceRequest, PredictRequest
from mymusic.organize.service import OrganizerService, predicted_ext
from mymusic.settings import Settings, SettingsStore
from mymusic.tools.service import ToolsService

QUIET = {"embed_covers": False, "save_cover_file": False, "artist_image": False,
         "use_lastfm": False, "use_fingerprint": False}


class Prober:
    def __init__(self):
        self.results = {}

    def get(self, probe_id):
        return self.results.get(probe_id)


def make_service(org, fake=None):
    service = OrganizerService(
        settings=org.settings, secrets=MemorySecretStore(), tools=org.tools, paths=org.paths, db=org.db,
        bus=org.bus, jobs=org.jobs, prober=org.prober, engine_factory=engine_factory(fake or org.fake),
    )
    service.start()
    return service


@pytest.fixture()
def org(tmp_path, paths, silence_files):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    library = tmp_path / "Music"
    library.mkdir()
    settings.update({"library": {"root": str(library)}, "organize": QUIET})
    bus = EventBus()
    events = []
    bus.add_listener(events.append)
    env = SimpleNamespace(
        db=db, settings=settings, library=library, inbox=library / "_inbox", bus=bus, events=events,
        jobs=JobStore(db), paths=paths, prober=Prober(), fake=TitleIdentifier(),
        tools=ToolsService(paths, settings, bus, which=lambda name: None, version_of=lambda cmd: None),
        silence=silence_files["mp3"],
    )
    env.inbox.mkdir()
    env.service = make_service(env)
    yield env
    env.service.stop()
    bus.close()
    db.close()


def add_job(org, tracks, folder=""):
    """Задание загрузки с готовыми файлами во входящих. tracks: [(title, artist)]."""
    job_id = f"job{len(org.jobs.jobs()) + 1}"
    items = []
    paths = []
    for index, (title, artist) in enumerate(tracks, 1):
        path = put_audio(org.silence, org.inbox / folder if folder else org.inbox,
                         f"{artist} - {title} [v{job_id}{index}].mp3", TagSet(title=title, artist=artist))
        paths.append(path)
        items.append({"id": f"{job_id}-i{index}", "job_id": job_id, "idx": index,
                      "url": f"https://www.youtube.com/watch?v=v{index}", "tags": json.dumps({"title": title}),
                      "state": "done", "progress": 1.0, "file_path": str(path)})
    org.jobs.insert({"id": job_id, "created_at": f"2026-10-10T00:00:0{len(paths)}", "updated_at": "t",
                     "source_url": "s", "title": tracks[0][0], "subtitle": None, "thumbnail": "thumb",
                     "kind": "single", "mode": "tracks", "options": "{}", "album": None, "folder": folder,
                     "state": "done"}, items)
    return job_id, paths


def target(org, *parts):
    return org.library.joinpath(*parts)


def test_auto_group_moves_to_library(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (path,) = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    job = org.jobs.job(job_id)
    expected = target(org, PF, "Animals (1977)", "01 - Dogs.mp3")
    assert job.organize_state == "done"
    assert job.items[0].final_path == str(expected) and expected.exists() and not path.exists()
    assert job.journal and org.service.runs.get(job.journal).source == "download"
    assert org.service.list_decisions() == []


def test_doubtful_group_becomes_decision(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs"),
                                 release("r3", "Live", score=0.6, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert org.jobs.job(job_id).organize_state == "needs_decision"
    decisions = org.service.list_decisions()
    assert len(decisions) == 1 and decisions[0].job_id == job_id and decisions[0].thumbnail == "thumb"
    detail = org.service.decision_detail(decisions[0].group_id)
    assert [c.release_id for c in detail.alternatives] == ["r2", "r3"]
    assert path.exists()
    assert any(e["type"] == "notice" and e["data"].get("kind") == "needs_decision" for e in org.events)


def test_resolve_with_release(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs"),
                                 release("r3", "Live", score=0.6, track_title="Pigs")]
    job_id, _ = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    result = org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r3")).result(10)
    assert result.group.status == "chosen" and result.journal
    assert target(org, PF, "Live (1977)", "01 - Pigs.mp3").exists()
    assert org.service.decisions.get(group_id).state == "resolved"
    assert org.jobs.job(job_id).organize_state == "done"


def test_resolve_skip_keeps_file_in_inbox(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.resolve_decision(group_id, ChoiceRequest(kind="skip")).result(10)
    renamed = org.inbox / f"{PF} - Pigs.mp3"
    assert renamed.exists() and not path.exists()
    item = org.jobs.job(job_id).items[0]
    assert item.file_path == str(renamed) and item.final_path is None
    assert org.jobs.job(job_id).organize_state == "in_inbox"
    assert org.service.decisions.get(group_id).state == "skipped"


def test_decision_survives_restart(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, _ = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.stop()
    org.service = make_service(org)
    org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r2")).result(10)
    assert target(org, PF, "Animals (1977)", "01 - Pigs.mp3").exists()


def test_missing_files_make_decision_stale(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.stop()
    path.unlink()
    org.service = make_service(org)
    with pytest.raises(LookupError):
        org.service.decision_detail(group_id)
    assert org.service.decisions.get(group_id).state == "stale"


def test_unsorted_is_tidied_and_listed(org):
    job_id, (path,) = add_job(org, [("Nobody Knows", "Band")])
    org.service.enqueue_job(job_id).result(10)
    tidy = org.inbox / "Band - Nobody Knows.mp3"
    assert tidy.exists() and not path.exists()
    job = org.jobs.job(job_id)
    assert job.organize_state == "in_inbox"
    assert job.items[0].file_path == str(tidy)
    listed = org.service.inbox_files()
    assert [f.name for f in listed] == ["Band - Nobody Knows.mp3"]
    assert listed[0].job_id == job_id and listed[0].note == "релиз не найден"
    assert listed[0].source_url == "https://www.youtube.com/watch?v=v1"


def test_accept_moves_by_own_tags(org):
    path = put_audio(org.silence, org.inbox, "x.mp3", TagSet(title="Song", artist="Band"))
    result = org.service.accept([str(path)]).result(10)
    assert result["moved"] == 1 and result["journal"]
    assert target(org, "Band", "Singles", "Band - Song.mp3").exists()
    assert org.service.runs.get(result["journal"]).source == "inbox"


def test_accept_reports_missing_tags(org):
    path = put_audio(org.silence, org.inbox, "x.mp3", TagSet(title="Song"))
    result = org.service.accept([str(path)]).result(10)
    assert result["moved"] == 0 and result["errors"]
    assert path.exists()


def test_trash_only_inside_inbox(org, monkeypatch, tmp_path):
    import send2trash

    trashed = []
    monkeypatch.setattr(send2trash, "send2trash", trashed.append)
    path = put_audio(org.silence, org.inbox, "x.mp3", TagSet(title="Song"))
    assert org.service.trash([str(path)]) == 1
    assert trashed == [str(path)]
    outside = put_audio(org.silence, tmp_path / "elsewhere", "y.mp3", TagSet(title="Song"))
    with pytest.raises(ValueError):
        org.service.trash([str(outside)])
    assert trashed == [str(path)]


def test_reidentify_inbox_file(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    path = put_audio(org.silence, org.inbox, "d.mp3", TagSet(title="Dogs", artist=PF))
    outcome = org.service.reidentify([str(path)], "normal").result(10)
    assert outcome["counts"]["applied"] == 1
    assert target(org, PF, "Animals (1977)", "01 - Dogs.mp3").exists()


def test_journal_list_detail_and_undo(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (path,) = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    journals = org.service.journals()
    assert len(journals) == 1 and journals[0].job_id == job_id
    detail = org.service.journal_detail(journals[0].name)
    assert "move" in [entry.op for entry in detail.entries]
    preview = org.service.undo(journals[0].name, dry_run=True).result(10)
    assert preview["moves"] == 1 and target(org, PF, "Animals (1977)", "01 - Dogs.mp3").exists()
    org.service.undo(journals[0].name, dry_run=False).result(10)
    assert path.exists()
    job = org.jobs.job(job_id)
    assert job.items[0].final_path is None and job.items[0].file_path == str(path)
    assert job.organize_state == "in_inbox"
    assert org.service.journals()[0].undone_at is not None
    with pytest.raises(LookupError):
        org.service.journal_detail("../app.db")


def test_empty_journal_is_not_listed(org):
    path = put_audio(org.silence, org.inbox, "Band - Song.mp3", TagSet(title="Song", artist="Band"))
    outcome = org.service.reidentify([str(path)], "normal").result(10)
    assert outcome["journal"] is None
    assert org.service.journals() == []
    assert not list((org.paths.musictidy / "journal").glob("*.jsonl"))
    assert path.exists()


def test_recovery_on_start(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    org.service.stop()
    job_id, _ = add_job(org, [("Dogs", PF)])
    org.jobs.update_job(job_id, organize_state="pending")
    org.service = make_service(org)
    org.service.queue.submit(100, "wait", lambda: None).result(10)
    assert org.jobs.job(job_id).organize_state == "done"


def test_predict(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    entry = Entry(id="v1", url="u", extractor="Youtube", title="Dogs", duration=2.0,
                  tags=TagGuess(title="Dogs", artist=PF))
    org.prober.results["p1"] = ProbeResult(probe_id="p1", kind="single", source_url="u", extractor="Youtube",
                                           title="Dogs", entries=[entry])
    prediction = org.service.predict(PredictRequest(probe_id="p1", format="mp3"))
    assert prediction.status == "auto" and prediction.match.release_id == "r1"
    assert prediction.tracks[0].entry_id == "v1"
    assert prediction.tracks[0].target_relative == os.path.join(PF, "Animals (1977)", "01 - Dogs.mp3")
    assert not target(org, PF).exists()
    with pytest.raises(LookupError):
        org.service.predict(PredictRequest(probe_id="missing"))


def test_predicted_ext():
    probe = ProbeResult(probe_id="p", kind="single", source_url="u", extractor="Youtube", title="t",
                        formats=[{"format_id": "251", "acodec": "opus", "abr": 130}])
    assert predicted_ext(probe, "original") == "opus"
    assert predicted_ext(probe, "mp3") == "mp3"
    m4a = ProbeResult(probe_id="p", kind="single", source_url="u", extractor="Youtube", title="t",
                      formats=[{"format_id": "140", "acodec": "mp4a.40.2", "ext": "m4a"}])
    assert predicted_ext(m4a, "original") == "m4a"


def test_clear_choices_and_check(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, _ = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r2")).result(10)
    assert org.service.clear_choices().result(10) >= 1
    assert org.service.check() == []


MBID = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"


def test_assign_release_moves_inbox_file(org):
    org.fake.fetched[MBID] = release(MBID, "Meddle", track_title="Echoes", date="1971")
    path = put_audio(org.silence, org.inbox, "e.mp3", TagSet(title="Echoes", artist=PF))
    result = org.service.assign([str(path)], f"https://musicbrainz.org/release/{MBID}").result(10)
    assert result["moved"] == 1 and result["errors"] == [] and result["journal"]
    assert target(org, PF, "Meddle (1971)", "01 - Echoes.mp3").exists() and not path.exists()
    assert org.service.runs.get(result["journal"]).source == "inbox"


def test_assign_checks_release_text_and_reports_unknown_release(org):
    path = put_audio(org.silence, org.inbox, "e.mp3", TagSet(title="Echoes", artist=PF))
    with pytest.raises(ValueError):
        org.service.assign([str(path)], f"https://musicbrainz.org/artist/{MBID}")
    result = org.service.assign([str(path)], MBID).result(10)
    assert result["moved"] == 0 and "не найден" in result["errors"][0]
    assert path.exists()


def test_inbox_action_settles_pending_decision(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert len(org.service.list_decisions()) == 1
    org.service.accept([str(path)]).result(10)
    assert org.service.list_decisions() == []
    assert org.jobs.job(job_id).organize_state == "done"
    assert any(e["type"] == "decisions" and e["data"] == {"count": 0} for e in org.events)


def test_undo_reopens_decision(org):
    org.fake.by_title["Pigs"] = [release("r2", score=0.7, track_title="Pigs")]
    job_id, (path,) = add_job(org, [("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    group_id = org.service.list_decisions()[0].group_id
    result = org.service.resolve_decision(group_id, ChoiceRequest(kind="release", value="r2")).result(10)
    org.service.undo(result.journal, dry_run=False).result(10)
    assert path.exists()
    assert [decision.group_id for decision in org.service.list_decisions()] == [group_id]
    assert org.jobs.job(job_id).organize_state == "needs_decision"


def test_organizer_task_names_the_job(org):
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, _ = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert any(e["type"] == "organizer" and e["data"]["task"] == "Организация «Dogs»" for e in org.events)


def test_unreachable_archive_is_a_calm_notice_told_once(org):
    from musictidy.engine import Event

    sink = org.service._sink("key", "Задача")
    archive = Event("warning", code="caa_unavailable", message="archive.org не отвечает")
    sink(archive)
    sink(archive)
    sink(Event("warning", message="Не отвечали и были пропущены: api.deezer.com"))
    notices = [event["data"] for event in org.events if event["type"] == "notice"]
    assert [notice["level"] for notice in notices] == ["info", "warning"]
    assert "Cover Art Archive" in notices[0]["message"]


# --- Медиатека ---------------------------------------------------------------


class FakeCollection:
    """Медиатека, где отпечаток совпадает у треков с названием из doubles."""

    def __init__(self, doubles=()):
        self.doubles = set(doubles)
        self.rescans = 0
        self.asked = []

    def same_recording(self, path, target, root, artist, albumartist, duration=None):
        from mymusic.collection.match import LibraryTrack

        self.asked.append(path.name)
        title = path.name.split(" - ", 1)[1].split(" [", 1)[0]
        return LibraryTrack(path=f"{artist}/{title}.mp3", title=title) if title in self.doubles else None

    def rescan(self):
        self.rescans += 1


def with_collection(org, collection=None):
    nas = org.library.parent / "NAS"
    nas.mkdir(exist_ok=True)
    org.settings.update({"library": {"collection": str(nas)}})
    org.service.stop()
    org.service = OrganizerService(
        settings=org.settings, secrets=MemorySecretStore(), tools=org.tools, paths=org.paths, db=org.db,
        bus=org.bus, jobs=org.jobs, prober=org.prober, engine_factory=engine_factory(org.fake),
        collection=collection,
    )
    org.service.start()
    return nas


def test_collection_receives_organized_files(org):
    nas = with_collection(org, FakeCollection())
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (path,) = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    expected = nas / PF / "Animals (1977)" / "01 - Dogs.mp3"
    job = org.jobs.job(job_id)
    assert expected.exists() and not path.exists() and job.items[0].final_path == str(expected)
    assert org.service.runs.get(job.journal).root == str(nas)
    assert org.service.collection.rescans >= 1
    assert not (org.library / PF).exists()


def test_existing_artist_folder_is_reused(org):
    nas = with_collection(org)
    (nas / "PINK FLOYD").mkdir()
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, _ = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    assert (nas / "PINK FLOYD" / "Animals (1977)" / "01 - Dogs.mp3").exists()
    assert sorted(child.name for child in nas.iterdir()) == ["PINK FLOYD"]


def test_unreachable_collection_keeps_files_in_inbox(org):
    nas = with_collection(org)
    nas.rmdir()
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (path,) = add_job(org, [("Dogs", PF)])
    org.service.enqueue_job(job_id).result(10)
    job = org.jobs.job(job_id)
    assert path.exists() and job.organize_state == "in_inbox"
    assert job.items[0].organize_note == "медиатека не отвечала"
    assert any(e["type"] == "notice" and e["data"]["level"] == "warning" for e in org.events)
    assert [entry.name for entry in org.service.inbox_files()] == [path.name]


def test_fingerprint_double_waits_in_inbox(org):
    nas = with_collection(org, FakeCollection(doubles={"Dogs"}))
    org.fake.by_title["Dogs"] = [release("r1")]
    org.fake.by_title["Pigs"] = [release("r2", track_title="Pigs")]
    job_id, (dogs, pigs) = add_job(org, [("Dogs", PF), ("Pigs", PF)])
    org.service.enqueue_job(job_id).result(10)
    job = org.jobs.job(job_id)
    assert dogs.exists() and not pigs.exists()
    assert job.organize_state == "in_inbox" and job.organize_summary["duplicates"] == 1
    assert any(e["type"] == "notice" and "уже есть в медиатеке" in e["data"]["message"] for e in org.events)
    note = next(item.organize_note for item in job.items if item.file_path == str(dogs))
    assert note == f"уже есть в медиатеке: {Path(PF, 'Dogs.mp3')}"
    # Остальной альбом не ждёт дубля и уходит в медиатеку.
    assert [path.name for path in (nas / PF).rglob("*.mp3")] == ["Pigs.mp3"]


def test_kept_duplicate_skips_fingerprint(org):
    collection = FakeCollection(doubles={"Dogs"})
    nas = with_collection(org, collection)
    org.fake.by_title["Dogs"] = [release("r1")]
    job_id, (dogs,) = add_job(org, [("Dogs", PF)])
    org.db.execute("UPDATE job_items SET keep_duplicate = 1 WHERE job_id = ?", (job_id,))
    org.service.enqueue_job(job_id).result(10)
    assert not dogs.exists() and (nas / PF / "Animals (1977)" / "01 - Dogs.mp3").exists()
    assert collection.asked == []


def test_inbox_actions_do_not_check_fingerprint(org):
    collection = FakeCollection(doubles={"Echoes"})
    nas = with_collection(org, collection)
    org.fake.fetched[MBID] = release(MBID, "Meddle", track_title="Echoes", date="1971")
    path = put_audio(org.silence, org.inbox, f"{PF} - Echoes.mp3", TagSet(title="Echoes", artist=PF))
    org.service.assign([str(path)], MBID).result(10)
    assert (nas / PF / "Meddle (1971)" / "01 - Echoes.mp3").exists() and collection.asked == []
