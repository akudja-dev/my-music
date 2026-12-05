"""Ручной разбор папки шагами по группе."""

from __future__ import annotations

import threading
from types import SimpleNamespace

import pytest
from fakes import wait_until
from organize_fakes import PF, TitleIdentifier, engine_factory, put_audio, release

from musictidy.models import TagSet
from mymusic.db import Database
from mymusic.downloads.store import JobStore
from mymusic.events import EventBus
from mymusic.keystore import MemorySecretStore
from mymusic.organize.dto import RunRequest, RunResolveRequest
from mymusic.organize.queue import PRIORITY_USER
from mymusic.organize.service import OrganizerService
from mymusic.settings import Settings, SettingsStore
from mymusic.tools.service import ToolsService

QUIET = {"embed_covers": False, "save_cover_file": False, "artist_image": False,
         "use_lastfm": False, "use_fingerprint": False}


@pytest.fixture()
def env(tmp_path, paths, silence_files):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    library = tmp_path / "Music"
    library.mkdir()
    settings.update({"library": {"root": str(library)}, "organize": QUIET})
    bus = EventBus()
    events = []
    bus.add_listener(events.append)
    fake = TitleIdentifier({"Dogs": [release("r1")],
                            "Pigs": [release("r2", score=0.7, track_title="Pigs"),
                                     release("r3", "Live", score=0.6, track_title="Pigs")]})
    service = OrganizerService(
        settings=settings, secrets=MemorySecretStore(),
        tools=ToolsService(paths, settings, bus, which=lambda name: None, version_of=lambda cmd: None),
        paths=paths, db=db, bus=bus, jobs=JobStore(db), engine_factory=engine_factory(fake),
    )
    service.start()
    old = library / "Old"
    put_audio(silence_files["mp3"], old / "a", "dogs.mp3", TagSet(title="Dogs", artist=PF, album="A1"))
    put_audio(silence_files["mp3"], old / "b", "pigs.mp3", TagSet(title="Pigs", artist=PF, album="A2"))
    yield SimpleNamespace(service=service, runs=service.manual, library=library, old=old, fake=fake,
                          events=events, silence=silence_files["mp3"])
    service.stop()
    bus.close()
    db.close()


def ready(env, run_id):
    return wait_until(lambda: env.runs.get(run_id).state in ("ready", "failed", "canceled"), timeout=10)


def by_status(run):
    return {group.status: group for group in run.groups}


def test_dto_survives_concurrent_group_updates(env):
    # Воркер очереди добавляет группы, HTTP-поток в это время строит dto:
    # итерация меняющегося словаря иначе падает с RuntimeError.
    from dataclasses import replace

    run = env.runs.start(RunRequest(root=str(env.old)))
    assert ready(env, run.id)
    manual = env.runs._require(run.id)
    template = next(iter(manual.groups.values()))
    stop = threading.Event()

    def writer():
        number = 0
        while not stop.is_set() and number < 40:
            extra = replace(template, group_id=f"extra-{number}")
            with manual.lock:
                manual.groups[extra.group_id] = extra
            number += 1

    thread = threading.Thread(target=writer, daemon=True)
    thread.start()
    try:
        for _ in range(40):
            assert env.runs.get(run.id).id == run.id
    finally:
        stop.set()
        thread.join(5)


def test_analyze_then_apply_selected(env):
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert run.state == "analyzing"
    assert ready(env, run.id)
    run = env.runs.get(run.id)
    assert run.state == "ready"
    assert sorted(by_status(run)) == ["ask", "auto"]
    assert run.summary == {"auto": 1, "ask": 1}
    auto = by_status(run)["auto"]
    result = env.runs.apply(run.id, [auto.group_id])
    assert result.applied == [auto.group_id] and result.journal
    assert (env.library / PF / "Animals (1977)" / "01 - Dogs.mp3").exists()
    assert not (env.old / "a").exists()
    after = env.runs.get(run.id)
    assert by_status(after)["auto"].applied is True
    assert after.journals == [result.journal]
    assert any(e["type"] == "run_group" for e in env.events)


def test_undo_returns_applied_groups_to_the_plan(env):
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert ready(env, run.id)
    auto = by_status(env.runs.get(run.id))["auto"]
    result = env.runs.apply(run.id, [auto.group_id])
    env.events.clear()
    env.service.undo(result.journal, dry_run=False).result(timeout=10)
    assert (env.old / "a" / "dogs.mp3").exists()
    after = env.runs.get(run.id)
    assert by_status(after)["auto"].applied is False
    assert "applied" not in after.summary
    reopened = [e["data"] for e in env.events if e["type"] == "run_group"]
    assert [(e["run_id"], e["group"]["group_id"], e["group"]["applied"]) for e in reopened] == [
        (run.id, auto.group_id, False)]
    again = env.runs.apply(run.id, [auto.group_id])
    assert again.applied == [auto.group_id]
    # Движок разбора живёт весь разбор, но счётчики у каждого применения свои.
    assert again.files_moved == result.files_moved == 1
    assert again.journal != result.journal
    journal = next(item for item in env.service.journals() if item.name == again.journal)
    assert journal.counts["files_moved"] == 1


def test_resolve_then_apply(env):
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert ready(env, run.id)
    ask = by_status(env.runs.get(run.id))["ask"]
    chosen = env.runs.resolve(run.id, RunResolveRequest(group_id=ask.group_id, kind="release", value="r3"))
    assert chosen.status == "chosen" and chosen.applicable
    env.runs.apply(run.id, [ask.group_id])
    assert (env.library / PF / "Live (1977)" / "01 - Pigs.mp3").exists()


def test_cancel(env):
    env.fake.delay = 0.3
    for index in range(5):
        put_audio(env.silence, env.old / f"x{index}", "song.mp3", TagSet(title=f"Song {index}", artist="X", album=f"L{index}"))
    run = env.runs.start(RunRequest(root=str(env.old)))
    env.runs.cancel(run.id)
    assert ready(env, run.id)
    assert env.runs.get(run.id).state == "canceled"


def test_user_task_runs_between_steps(env):
    env.fake.delay = 0.2
    for index in range(4):
        put_audio(env.silence, env.old / f"x{index}", "song.mp3", TagSet(title=f"Song {index}", artist="X", album=f"L{index}"))
    order = []
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert wait_until(lambda: env.runs.get(run.id).groups, timeout=10)
    done = threading.Event()
    env.service.queue.submit(PRIORITY_USER, "user", lambda: (order.append("user"), done.set()))
    assert done.wait(5)
    order.append("run-ready" if env.runs.get(run.id).state == "ready" else "run-busy")
    assert order == ["user", "run-busy"]
    assert ready(env, run.id)


def test_missing_folder_and_dispose(env, tmp_path):
    with pytest.raises(ValueError):
        env.runs.start(RunRequest(root=str(tmp_path / "nope")))
    run = env.runs.start(RunRequest(root=str(env.old)))
    assert ready(env, run.id)
    env.runs.dispose(run.id)
    with pytest.raises(LookupError):
        env.runs.get(run.id)


def test_old_runs_are_pruned(env):
    ids = []
    for _ in range(4):
        run = env.runs.start(RunRequest(root=str(env.old)))
        assert ready(env, run.id)
        ids.append(run.id)
    with pytest.raises(LookupError):
        env.runs.get(ids[0])
    assert env.runs.get(ids[-1]).state == "ready"
