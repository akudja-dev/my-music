"""Основа организации: конфиг music-tidy, хранилища, очередь, модели."""

from __future__ import annotations

import os
import threading
from pathlib import Path

import pytest

from musictidy.decisions import Problem
from musictidy.engine import GroupResult
from musictidy.models import AlbumCandidate, AlbumPlan, MBTrack, ReleaseMatch, TagSet, Track, TrackPlan
from mymusic.db import Database
from mymusic.downloads.manager import planned_tags
from mymusic.downloads.models import Entry, ProbeResult, TagGuess
from mymusic.downloads.store import JobStore
from mymusic.keystore import MemorySecretStore
from mymusic.organize.config import FALLBACK_CONTACT, build_config
from mymusic.organize.dto import ProblemDTO, group_dto, problem_dto, warning_dto
from mymusic.organize.queue import TaskQueue
from mymusic.organize.store import DecisionStore, RunStore
from mymusic.settings import Settings


class TestConfig:
    def test_maps_settings(self, paths):
        settings = Settings()
        settings.library.track_file = "{track} {title}"
        settings.library.inbox_name = "_in"
        settings.organize.auto_accept = 0.9
        settings.organize.contact_email = "me@example.com"
        settings.organize.embed_artist_image = True
        settings.organize.cover_art_archive = False
        secrets = MemorySecretStore({"acoustid_api_key": "acid", "lastfm_api_key": "lfm"})
        config = build_config(settings, paths, secrets, for_downloads=True)
        assert config.covers.embed_artist_image is True
        assert Settings().organize.embed_artist_image is False
        assert config.covers.cover_art_archive is False
        assert Settings().organize.cover_art_archive is True
        assert config.work_dir == paths.musictidy and config.bin_dir == paths.tools
        assert config.paths.track_file == "{track} {title}"
        assert config.matching.auto_accept == 0.9
        assert config.covers.replace_existing is True
        assert "_in" in config.behavior.skip_dirs and ".tmp" in config.behavior.skip_dirs
        assert config.credentials.acoustid_api_key == "acid"
        assert "me@example.com" in config.user_agent
        assert config.dry_run is False and config.remember_choices is True

    def test_manual_run_keeps_existing_art(self, paths):
        config = build_config(Settings(), paths, MemorySecretStore(), for_downloads=False)
        assert config.covers.replace_existing is False
        assert FALLBACK_CONTACT in config.user_agent

    def test_modes(self, paths):
        settings = Settings()
        settings.organize.use_fingerprint = False
        rename = build_config(settings, paths, MemorySecretStore(), mode="rename_only")
        assert rename.rename_only and not (rename.use_lastfm or rename.use_fingerprint or rename.use_covers)
        fp = build_config(settings, paths, MemorySecretStore(), mode="fingerprint_only")
        assert fp.fingerprint_only and fp.use_fingerprint

    def test_fpcalc_path_exported(self, paths, monkeypatch):
        monkeypatch.delenv("FPCALC", raising=False)
        build_config(Settings(), paths, MemorySecretStore(), fpcalc="C:/tools/fpcalc.exe")
        assert os.environ["FPCALC"] == "C:/tools/fpcalc.exe"


@pytest.fixture()
def db(tmp_path):
    database = Database(tmp_path / "app.db")
    yield database
    database.close()


def test_decision_store(db):
    store = DecisionStore(db)
    store.add("g1", "job1", ["C:/a.mp3"], "Band - Song")
    store.add("g2", None, ["C:/b.mp3"], "Other")
    assert [r.group_id for r in store.pending()] == ["g1", "g2"]
    assert [r.group_id for r in store.pending_for_job("job1")] == ["g1"]
    store.set_state("g1", "resolved")
    assert store.get("g1").state == "resolved"
    assert store.get("g2").files == ["C:/b.mp3"]
    assert store.get("missing") is None


def test_run_store(db):
    store = RunStore(db)
    store.add("run-1.jsonl", "download", "job1", "Song", "C:/Music", {"files_moved": 1})
    record = store.get("run-1.jsonl")
    assert (record.source, record.counts["files_moved"], record.undone_at) == ("download", 1, None)
    store.mark_undone("run-1.jsonl")
    assert store.get("run-1.jsonl").undone_at is not None
    assert [r.journal for r in store.all()] == ["run-1.jsonl"]


class TestQueue:
    def test_priority_order(self):
        queue = TaskQueue()
        queue.start()
        gate = threading.Event()
        order = []
        queue.submit(50, "blocker", lambda: gate.wait(2))
        low = queue.submit(50, "low", lambda: order.append("low"))
        high = queue.submit(0, "high", lambda: order.append("high"))
        gate.set()
        low.result(2)
        high.result(2)
        queue.stop()
        assert order == ["high", "low"]

    def test_exception_goes_to_future(self):
        queue = TaskQueue()
        queue.start()
        future = queue.submit(0, "boom", lambda: 1 / 0)
        assert isinstance(future.exception(2), ZeroDivisionError)
        queue.stop()

    def test_busy_callback(self):
        labels = []
        queue = TaskQueue(on_busy=labels.append)
        queue.start()
        queue.submit(0, "work", lambda: None).result(2)
        queue.stop()
        assert "work" in labels and labels[-1] is None

    def test_stop_cancels_pending(self):
        queue = TaskQueue()
        queue.start()
        gate = threading.Event()
        queue.submit(0, "blocker", lambda: gate.wait(0.5))
        waiting = queue.submit(10, "later", lambda: "never")
        queue.stop()
        gate.set()
        assert waiting.cancelled() or waiting.done()


def test_group_dto(tmp_path):
    root = tmp_path / "Music"
    track = Track(path=root / "_inbox" / "a.mp3", duration=200.0, tags=TagSet(title="Dogs", artist="Pink Floyd"))
    candidate = AlbumCandidate(key="k", tracks=[track], source_dir=root / "_inbox", guessed_artist="Pink Floyd")
    match = ReleaseMatch(
        release_id="r1", releasegroup_id="g1", title="Animals", artist="Pink Floyd", artist_id=None,
        date="1977-01-23", country="GB", status="Official", track_count=1, score=0.93,
        breakdown={"titles": 1.0},
        tracks=[MBTrack(position=1, disc=1, title="Dogs", length_ms=198000, recording_id=None,
                        artist="Pink Floyd", artist_id=None)],
        mapping={0: 0},
    )
    target = root / "Pink Floyd" / "Animals (1977)" / "01 - Dogs.mp3"
    plan = AlbumPlan(candidate=candidate, match=match, status="auto",
                     track_plans=[TrackPlan(track=track, target_path=target,
                                            new_tags=TagSet(title="Dogs", album="Animals"),
                                            changes={"album": (None, "Animals")}, needs_art=True)])
    dto = group_dto(GroupResult("gid", candidate, "auto", None, [match], plan), root, job_id="job1")
    assert dto.title == "Pink Floyd - Dogs"
    assert dto.match.cover_url == "https://coverartarchive.org/release/r1/front-250"
    assert dto.match.musicbrainz_url == "https://musicbrainz.org/release/r1"
    assert dto.match.mapping[0].duration_diff == 2.0
    assert dto.plan.tracks[0].target_relative == str(Path("Pink Floyd") / "Animals (1977)" / "01 - Dogs.mp3")
    assert dto.plan.tracks[0].changes[0].model_dump() == {"field": "album", "old": None, "new": "Animals"}
    assert dto.plan.target_dir == str(Path("Pink Floyd") / "Animals (1977)")
    assert dto.applicable is True and dto.job_id == "job1"


def test_planned_tags():
    entries = [Entry(id="a", url="u1", extractor="Youtube", title="A", index=1, tags=TagGuess(title="A", artist="X")),
               Entry(id="b", url="u2", extractor="Youtube", title="B", index=2, tags=TagGuess(title="B", artist="X"))]
    probe = ProbeResult(probe_id="p", kind="playlist", source_url="s", extractor="YoutubeTab", title="LP",
                        uploader="X", album=TagGuess(album="LP", albumartist="X", year=2001), entries=entries)
    album, tags = planned_tags(probe, entries, "album", {"b": TagGuess(title="B (Live)")}, None)
    assert album.album == "LP"
    assert [(t.title, t.tracknumber, t.tracktotal, t.album) for t in tags] == [
        ("A", 1, 2, "LP"), ("B (Live)", 2, 2, "LP")]
    _, plain = planned_tags(probe, entries, "tracks", {}, None)
    assert plain[0].album is None and plain[0].tracknumber is None


def test_items_by_paths(db, tmp_path):
    store = JobStore(db)
    path = tmp_path / "x.mp3"
    store.insert({"id": "j", "created_at": "t", "updated_at": "t", "source_url": "s", "title": "T", "subtitle": None,
                  "thumbnail": None, "kind": "single", "mode": "tracks", "options": "{}", "album": None,
                  "folder": "", "state": "done"},
                 [{"id": "i", "job_id": "j", "idx": 1, "url": "u", "tags": "{}", "state": "done",
                   "file_path": str(path)}])
    found = store.items_by_paths([str(path).upper()])
    assert [item.id for item in found.values()] == ["i"]
    store.update_job("j", organize_state="pending")
    assert store.job_ids_with_organize_state(["pending", "running"]) == ["j"]


def test_fractional_sizes_from_older_rows_are_read(db):
    store = JobStore(db)
    store.insert({"id": "j", "created_at": "t", "updated_at": "t", "source_url": "s", "title": "T", "subtitle": None,
                  "thumbnail": None, "kind": "single", "mode": "tracks", "options": "{}", "album": None,
                  "folder": "", "state": "running"},
                 [{"id": "i", "job_id": "j", "idx": 1, "url": "u", "tags": "{}", "state": "downloading"}])
    store.update_item("i", downloaded_bytes=10.25, total_bytes=3219166.75)
    item = store.job("j").items[0]
    assert (item.downloaded_bytes, item.total_bytes) == (10, 3219167)


def test_hidden_job_leaves_queue_but_keeps_history(db, tmp_path):
    store = JobStore(db)
    path = tmp_path / "x.mp3"
    path.write_bytes(b"x")
    store.insert({"id": "j", "created_at": "t", "updated_at": "t", "source_url": "s", "title": "T", "subtitle": None,
                  "thumbnail": None, "kind": "playlist", "mode": "tracks", "options": "{}", "album": None,
                  "folder": "", "state": "partial"},
                 [{"id": "i", "job_id": "j", "idx": 1, "url": "u", "tags": "{}", "state": "done",
                   "file_path": str(path)},
                  {"id": "q", "job_id": "j", "idx": 2, "url": "u2", "tags": "{}", "state": "queued"}])
    assert store.hide_job("j") is True
    assert store.hide_job("j") is False
    assert store.jobs() == [] and store.finished_job_ids() == []
    assert store.queued_items(10) == []
    assert store.job("j").hidden is True
    assert [entry.item_id for entry in store.history()] == ["i"]
    assert store.item_by_file(str(path)).id == "i"


def test_history_pages_and_stats_only_the_page(db, tmp_path, monkeypatch):
    store = JobStore(db)
    items = []
    for number in range(6):
        path = tmp_path / f"{number}.mp3"
        if number % 2 == 0:
            path.write_bytes(b"x")
        items.append({"id": f"i{number}", "job_id": "j", "idx": number, "url": "u", "tags": "{}",
                      "state": "done", "file_path": str(path), "updated_at": f"2026-01-0{number + 1}T00:00:00"})
    store.insert({"id": "j", "created_at": "t", "updated_at": "t", "source_url": "s", "title": "T", "subtitle": None,
                  "thumbnail": None, "kind": "playlist", "mode": "tracks", "options": "{}", "album": None,
                  "folder": "", "state": "done"}, items)

    calls = []
    original = Path.exists

    def counting(self):
        calls.append(str(self))
        return original(self)

    monkeypatch.setattr(Path, "exists", counting)
    page = store.history(limit=2, offset=0)
    assert [entry.item_id for entry in page] == ["i5", "i4"]
    # stat по сетевой шаре дорогой: только показанная страница, не вся история.
    assert len(calls) == 2
    assert [entry.exists for entry in page] == [False, True]
    calls.clear()
    assert [entry.item_id for entry in store.history(limit=2, offset=2)] == ["i3", "i2"]
    assert len(calls) == 2
    calls.clear()
    assert store.history(limit=2, offset=10) == []
    assert calls == []


def test_problems_speak_the_app_language():
    lastfm = problem_dto(Problem("no_lastfm_key", "LASTFM_API_KEY не задан: жанры из Last.fm подтягиваться не будут"))
    assert lastfm == ProblemDTO(
        code="no_lastfm_key",
        message="Нет ключа Last.fm: жанры не подтянутся. Ключ задаётся в настройках, раздел «Ключи».",
    )
    key = problem_dto(Problem(
        "fingerprint_unavailable",
        "Фингерпринт недоступен: нет ACOUSTID_API_KEY (получить бесплатно: https://acoustid.org/new-application)",
        fatal=True,
    ))
    assert key.message == "Отпечатки недоступны: нет ключа AcoustID. Ключ задаётся в настройках, раздел «Ключи»."
    assert key.fatal
    fpcalc = problem_dto(Problem("fingerprint_unavailable", "Фингерпринт недоступен: не найден fpcalc (запустите с флагом --setup)"))
    assert fpcalc.message == "Отпечатки недоступны: не найден fpcalc. Установить его можно в настройках, раздел «Инструменты»."
    assert problem_dto(Problem("library_missing", "Папка не найдена")) == ProblemDTO(code="library_missing", message="Папка не найдена")


def test_unreachable_archive_warning_is_told_in_app_words():
    from musictidy.engine import Event

    calm = warning_dto(Event("warning", code="caa_unavailable", message="задайте cover_art_archive = false в разделе [covers]"))
    assert calm.code == "caa_unavailable" and calm.fatal is False
    assert "archive.org" in calm.message and "Cover Art Archive" in calm.message
    assert "[covers]" not in calm.message
    plain = warning_dto(Event("warning", message="Не отвечали и были пропущены: api.deezer.com"))
    assert plain == ProblemDTO(code="warning", message="Не отвечали и были пропущены: api.deezer.com")
