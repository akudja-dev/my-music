"""Очередь загрузок."""

from __future__ import annotations

import threading

import pytest
from fakes import fake_download, make_fake_ydl, wait_until

from musictidy.tags import read_file
from mymusic.db import Database
from mymusic.downloads.manager import DownloadManager, job_state, unique_folder
from mymusic.downloads.models import CreateJobRequest, Entry, ProbeResult, TagGuess
from mymusic.downloads.store import JobStore
from mymusic.events import EventBus
from mymusic.models import DownloadOptions
from mymusic.settings import Settings, SettingsStore


class Factory:
    def __init__(self, settings):
        self.settings = settings
        self.ydl_class = make_fake_ydl({})

    def create(self, extra=None):
        return self.ydl_class(dict(extra or {}))


class FakeProber:
    def __init__(self):
        self.results = {}

    def get(self, probe_id):
        return self.results.get(probe_id)

    def remember(self, result):
        self.results[result.probe_id] = result
        return result


@pytest.fixture()
def env(tmp_path, paths):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    library = tmp_path / "Music"
    library.mkdir()
    settings.update({"library": {"root": str(library)}})
    bus = EventBus()
    events = []
    bus.add_listener(events.append)
    store = JobStore(db)
    factory = Factory(settings)
    prober = FakeProber()
    done_jobs = []
    manager = DownloadManager(store, bus, settings, factory, prober, paths,
                              on_job_done=done_jobs.append, retry_delays=(0.01, 0.01), poll_interval=0.02,
                              sponsorblock=Gate(ok=True))
    environment = {"db": db, "settings": settings, "store": store, "factory": factory, "prober": prober,
                   "manager": manager, "library": library, "inbox": library / "_inbox",
                   "events": events, "done_jobs": done_jobs}
    yield environment
    manager.stop()
    bus.close()
    db.close()


def entry(video_id, title="Song", artist="Band", index=None, **kwargs):
    return Entry(id=video_id, url=f"https://www.youtube.com/watch?v={video_id}", extractor="Youtube",
                 title=title, index=index, tags=TagGuess(title=title, artist=artist), **kwargs)


def single_probe(env, video_id="vid1"):
    return env["prober"].remember(ProbeResult(
        probe_id=f"p-{video_id}", kind="single", source_url=f"https://www.youtube.com/watch?v={video_id}",
        extractor="Youtube", title="Song", entries=[entry(video_id)]))


def album_probe(env):
    return env["prober"].remember(ProbeResult(
        probe_id="p-album", kind="playlist", source_url="https://music.youtube.com/browse/MPREb_x",
        extractor="YoutubeMusicAlbum", title="LP", uploader="Band", is_album=True,
        album=TagGuess(album="LP", albumartist="Band", year=1999),
        entries=[entry("a1", "First", index=1), entry("a2", "Second", index=2)]))


def respond(env, mapping):
    env["factory"].ydl_class = make_fake_ydl(mapping)


def start_job(env, probe, **kwargs):
    env["manager"].start()
    request = CreateJobRequest(probe_id=probe.probe_id, entry_ids=[e.id for e in probe.entries], **kwargs)
    return env["manager"].create_job(request)


def state_of(env, job_id):
    return env["store"].job(job_id).state


def test_job_state_rules():
    assert job_state(["queued", "queued"]) == "queued"
    assert job_state(["done", "queued"]) == "running"
    assert job_state(["downloading", "done"]) == "running"
    assert job_state(["paused", "done"]) == "paused"
    assert job_state(["done", "done"]) == "done"
    assert job_state(["done", "failed"]) == "partial"
    assert job_state(["failed", "canceled"]) == "failed"
    assert job_state(["canceled"]) == "canceled"


def test_unique_folder(tmp_path):
    assert unique_folder(tmp_path, "Album: Live") == "Album - Live"
    assert unique_folder(tmp_path, "Album: Live") == "Album - Live (2)"


def test_single_download(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    item = env["store"].job(job.id).items[0]
    target = env["inbox"] / "Band - Song [vid1].mp3"
    assert item.file_path == str(target) and target.exists()
    tags, _, _, art = read_file(target)
    assert (tags.title, tags.artist, tags.comment) == ("Song", "Band", probe.entries[0].url)
    assert art
    assert not list(env["inbox"].glob("*.png"))
    assert env["store"].archive_has("youtube", "vid1")
    assert env["done_jobs"] == [job.id]
    assert env["store"].job(job.id).organize_state == "pending"
    assert any(event["type"] == "job_item" for event in env["events"])
    assert any(event["type"] == "job_progress" and 0 < event["data"]["progress"] < 1 for event in env["events"])


def test_album_mode(env, silence_files):
    probe = album_probe(env)
    respond(env, {e.url: fake_download(silence_files["mp3"], e.id) for e in probe.entries})
    job = start_job(env, probe, mode="album")
    assert job.folder == "LP"
    assert wait_until(lambda: state_of(env, job.id) == "done")
    files = sorted((env["inbox"] / "LP").glob("*.mp3"))
    assert len(files) == 2
    numbers = sorted(read_file(path)[0].tracknumber for path in files)
    assert numbers == [1, 2]
    first = read_file(env["inbox"] / "LP" / "Band - First [a1].mp3")[0]
    assert (first.album, first.albumartist, first.year, first.tracktotal) == ("LP", "Band", 1999, 2)


def test_user_override_wins(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe, overrides={"vid1": TagGuess(title="Fixed Title")})
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert (env["inbox"] / "Band - Fixed Title [vid1].mp3").exists()


def test_concurrency_limit(env, silence_files):
    env["settings"].update({"download": {"concurrency": 1}})
    probe = album_probe(env)
    counter = {"active": 0, "max": 0, "lock": threading.Lock()}
    respond(env, {e.url: fake_download(silence_files["mp3"], e.id, steps=20, counter=counter)
                  for e in probe.entries})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert counter["max"] == 1


def test_cancel_removes_partials(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release, part_file=True)})
    job = start_job(env, probe)
    assert wait_until(lambda: env["store"].job(job.id).items[0].state == "downloading")
    env["manager"].cancel_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "canceled")
    assert not list((env["inbox"] / ".tmp").glob("*.part"))
    assert env["done_jobs"] == []


def test_pause_and_resume(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release)})
    job = start_job(env, probe)
    assert wait_until(lambda: env["store"].job(job.id).items[0].state == "downloading")
    env["manager"].pause_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "paused")
    release.set()
    env["manager"].resume_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_network_error_is_retried(env, silence_files):
    from yt_dlp.utils import DownloadError

    probe = single_probe(env)
    attempts = {"n": 0}
    download = fake_download(silence_files["mp3"], "vid1")

    def flaky(ydl, url, is_download):
        attempts["n"] += 1
        if attempts["n"] < 3:
            raise DownloadError("ERROR: Unable to download webpage: <urlopen error timed out>")
        return download(ydl, url, is_download)

    respond(env, {probe.entries[0].url: flaky})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert attempts["n"] == 3


def test_failure_is_classified_and_retry_works(env, silence_files):
    from yt_dlp.utils import DownloadError

    probe = single_probe(env)
    url = probe.entries[0].url
    respond(env, {url: DownloadError("ERROR: [youtube] vid1: Sign in to confirm you're not a bot")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "failed")
    item = env["store"].job(job.id).items[0]
    assert (item.error.code, item.error.action) == ("sign_in", "enable_cookies")
    respond(env, {url: fake_download(silence_files["mp3"], "vid1")})
    env["manager"].retry_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_recovery_requeues_interrupted(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    request = CreateJobRequest(probe_id=probe.probe_id, entry_ids=["vid1"])
    job = env["manager"].create_job(request)
    item_id = env["store"].job(job.id).items[0].id
    env["store"].update_item(item_id, state="downloading")
    env["manager"].start()
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_split_chapters_creates_children(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1",
                                                      chapters=["Intro", "Main"])})
    job = start_job(env, probe, options=DownloadOptions(split_chapters=True))
    assert job.folder == "Song"
    assert wait_until(lambda: state_of(env, job.id) == "done")
    items = env["store"].job(job.id).items
    children = [item for item in items if item.file_path]
    assert len(children) == 2
    assert not (env["inbox"] / "Song" / "Band - Song [vid1].mp3").exists()
    first = read_file(env["inbox"] / "Song" / "01 - Intro [vid1].mp3")[0]
    assert (first.title, first.tracknumber, first.tracktotal, first.album) == ("Intro", 1, 2, "Song")


def test_remove_and_clear(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release)})
    job = start_job(env, probe)
    assert wait_until(lambda: env["store"].job(job.id).items[0].state == "downloading")
    with pytest.raises(ValueError):
        env["manager"].remove_job(job.id)
    release.set()
    assert wait_until(lambda: state_of(env, job.id) == "done")
    env["store"].update_job(job.id, organize_state="done")
    assert env["manager"].clear_finished() == 1
    assert env["manager"].job(job.id) is None
    assert env["manager"].jobs() == []
    assert env["manager"].clear_finished() == 0
    assert len(env["store"].history()) == 1


def test_removed_job_keeps_history_and_source(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    path = env["store"].history()[0].path
    env["manager"].remove_job(job.id)
    assert env["manager"].job(job.id) is None
    with pytest.raises(KeyError):
        env["manager"].remove_job(job.id)
    with pytest.raises(KeyError):
        env["manager"].retry_job(job.id)
    assert [entry.path for entry in env["store"].history()] == [path]
    assert env["store"].item_by_file(path).job_id == job.id


def test_estimated_size_is_stored_as_whole_bytes(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release, estimate=True)})
    job = start_job(env, probe)
    try:
        assert wait_until(lambda: env["store"].job(job.id).items[0].total_bytes is not None)
        assert env["manager"].job(job.id).items[0].total_bytes == 1001
    finally:
        release.set()
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_create_job_validation(env):
    with pytest.raises(LookupError):
        env["manager"].create_job(CreateJobRequest(probe_id="missing", entry_ids=["x"]))
    env["settings"].update({"library": {"root": None}})
    probe = single_probe(env)
    with pytest.raises(RuntimeError):
        env["manager"].create_job(CreateJobRequest(probe_id=probe.probe_id, entry_ids=["vid1"]))


def test_history(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    history = env["store"].history()
    assert len(history) == 1
    assert (history[0].title, history[0].artist, history[0].exists) == ("Song", "Band", True)
    assert env["store"].history(query="nothing-like-this") == []
    assert env["store"].item_by_file(history[0].path).id == history[0].item_id


class Gate:
    def __init__(self, ok):
        self.ok = ok
        self.marked = False

    def available(self):
        return self.ok and not self.marked

    def mark_down(self):
        self.marked = True


def postprocessor_keys(params):
    return [pp["key"] for pp in params.get("postprocessors", [])]


def test_unavailable_sponsorblock_is_skipped(env, silence_files):
    env["manager"].sponsorblock = Gate(ok=False)
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    created = env["factory"].ydl_class.created
    assert "SponsorBlock" not in postprocessor_keys(created[-1])


def test_sponsorblock_failure_retries_without_it(env, silence_files):
    from yt_dlp.utils import DownloadError

    gate = Gate(ok=True)
    env["manager"].sponsorblock = gate
    probe = single_probe(env)
    download = fake_download(silence_files["mp3"], "vid1")
    seen = []

    def behaviour(ydl, url, is_download):
        keys = postprocessor_keys(ydl.params)
        seen.append(keys)
        if "SponsorBlock" in keys:
            raise DownloadError("ERROR: Preprocessing: Unable to communicate with SponsorBlock API: timed out")
        return download(ydl, url, is_download)

    respond(env, {probe.entries[0].url: behaviour})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert "SponsorBlock" in seen[0] and "SponsorBlock" not in seen[-1]
    assert len(seen) == 2
    assert gate.marked is True
