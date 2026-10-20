"""Медиатека: сверка по названиям, отпечатки, индекс папки пользователя."""

from __future__ import annotations

import random
from pathlib import Path

import pytest
from organize_fakes import put_audio

from musictidy.models import TagSet
from mymusic.collection.fingerprint import SAME_RECORDING, pack, similarity, unpack
from mymusic.collection.index import CollectionIndex
from mymusic.collection.match import LibraryTrack, Lookup, album_key, artist_keys, title_key
from mymusic.db import Database
from mymusic.downloads.models import TagGuess
from mymusic.events import EventBus
from mymusic.settings import Settings, SettingsStore, check_library


class TestTitles:
    def test_noise_does_not_change_title(self):
        assert title_key("Come Undone (Official Video)") == title_key("Come Undone")
        assert title_key("Better Give Up (Original Mix)") == title_key("Better Give Up")
        assert title_key("Song (Radio Edit) [HD]") == title_key("song")
        assert title_key("Cold Heart (feat. Dua Lipa)") == title_key("Cold Heart")

    def test_versions_are_other_tracks(self):
        assert title_key("Cold Heart (PNAU Remix)") != title_key("Cold Heart")
        assert title_key("Song (Live)") != title_key("Song")
        assert title_key("Song (Acoustic)") != title_key("Song")

    def test_cyrillic_equals_latin(self):
        assert title_key("Не спеши") == title_key("Ne speshi")

    def test_album_editions(self):
        assert album_key("Vinyl #2 (Deluxe Edition)") == album_key("Vinyl #2")
        assert album_key("Animals (2018 Remaster)") == album_key("Animals")

    def test_artist_keys_split_guests(self):
        keys = artist_keys("Elton John & Dua Lipa")
        assert {"elton john", "dua lipa", "elton john dua lipa"} <= keys
        assert "rema" in artist_keys("Rema x Odeal")


def tracks(*items):
    return Lookup(LibraryTrack(**item) for item in items)


class TestLookup:
    def test_same_album(self):
        lookup = tracks({"path": "Zivert/Vinyl #2 (2021)/03 - Beverly Hills.mp3", "artist": "Zivert",
                         "album": "Vinyl #2", "title": "Beverly Hills"})
        found = lookup.find("Zivert", None, "Vinyl #2", "Beverly Hills")
        assert found is not None and found.same_album

    def test_other_album_is_still_found(self):
        lookup = tracks({"path": "Zivert/Vinyl #2 (2021)/03 - Beverly Hills.mp3", "artist": "Zivert",
                         "album": "Vinyl #2", "title": "Beverly Hills"})
        found = lookup.find("Zivert", None, None, "Beverly Hills (Official Video)")
        assert found is not None and not found.same_album

    def test_same_album_wins_over_single(self):
        lookup = tracks(
            {"path": "Zivert/Zivert - Life.mp3", "artist": "Zivert", "title": "Life"},
            {"path": "Zivert/Vinyl #1 (2019)/01 - Life.mp3", "artist": "Zivert", "album": "Vinyl #1",
             "title": "Life"},
        )
        found = lookup.find("Zivert", None, "Vinyl #1", "Life")
        assert found.same_album and found.track.path.endswith("01 - Life.mp3")

    def test_other_artist_is_not_a_duplicate(self):
        lookup = tracks({"path": "Sade/Sade - Smooth Operator.mp3", "artist": "Sade", "title": "Smooth Operator"})
        assert lookup.find("Someone Else", None, None, "Smooth Operator") is None

    def test_remix_is_not_a_duplicate(self):
        lookup = tracks({"path": "Elton John/x/1-01 - Cold Heart (PNAU remix).mp3", "artist": "Elton John",
                         "title": "Cold Heart (PNAU remix)"})
        assert lookup.find("Elton John", None, None, "Cold Heart") is None
        assert lookup.find("Elton John & Dua Lipa", None, None, "Cold Heart (PNAU Remix)") is not None

    def test_folder_and_filename_without_tags(self):
        lookup = tracks({"path": "Каста/Каста - Вокруг шум.mp3"}, {"path": "Astradreamer - Yo.opus"})
        assert lookup.find("Kasta", None, None, "Vokrug shum") is not None
        assert lookup.find("Astradreamer", None, None, "Yo") is not None

    def test_needs_artist_and_title(self):
        lookup = tracks({"path": "Sade/Sade - Smooth Operator.mp3", "artist": "Sade", "title": "Smooth Operator"})
        assert lookup.find(None, None, None, "Smooth Operator") is None
        assert lookup.find("Sade", None, None, "") is None

    def test_by_artist_and_folder(self):
        lookup = tracks(
            {"path": "Sade/Sade - Smooth Operator.mp3", "artist": "Sade", "title": "Smooth Operator"},
            {"path": "sade/Diamond Life (1984)/02 - Your Love.mp3"},
            {"path": "Sting/Sting - Desert Rose.mp3", "artist": "Sting", "title": "Desert Rose"},
        )
        assert [track.path for track in lookup.by_artist("Sade", None)] == [
            "Sade/Sade - Smooth Operator.mp3", "sade/Diamond Life (1984)/02 - Your Love.mp3"]
        assert len(lookup.in_folder("SADE")) == 2


def noise(seed, size=900):
    rng = random.Random(seed)
    return [rng.getrandbits(32) for _ in range(size)]


def blur(values, seed, flips=2):
    """Тот же звук в другом кодеке: несколько бит в каждом числе другие."""
    rng = random.Random(seed)
    result = []
    for value in values:
        for _ in range(flips):
            value ^= 1 << rng.randrange(12)
        result.append(value)
    return result


class TestFingerprint:
    def test_same_recording_other_codec(self):
        original = noise(1)
        assert similarity(original, blur(original, 2)) > 0.9

    def test_shifted_start(self):
        original = noise(1)
        intro = noise(3, 60)
        assert similarity(original, intro + blur(original, 4)) > 0.9

    def test_different_recordings(self):
        assert similarity(noise(1), noise(5)) < SAME_RECORDING

    def test_too_short_overlap(self):
        assert similarity(noise(1, 50), noise(1, 50)) == 0.0
        assert similarity([], noise(1)) == 0.0

    def test_pack_roundtrip(self):
        values = noise(7, 20)
        assert unpack(pack(values)) == values


class FakePrints:
    """Отпечаток по имени файла: одинаковое число в имени значит одну запись."""

    def __init__(self):
        self.calls: list[str] = []

    def __call__(self, path: Path):
        self.calls.append(path.name)
        seed = int("".join(char for char in path.stem if char.isdigit()) or 0)
        return 2.0, noise(seed)


@pytest.fixture()
def env(tmp_path, silence_files):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    collection = tmp_path / "NAS"
    collection.mkdir()
    (tmp_path / "Music").mkdir()
    settings.update({"library": {"root": str(tmp_path / "Music"), "collection": str(collection)}})
    bus = EventBus()
    events: list[dict] = []
    bus.add_listener(events.append)
    prints = FakePrints()
    index = CollectionIndex(db, settings, bus, fingerprinter=lambda: prints)

    def add(rel: str, **tags) -> Path:
        path = collection / rel
        return put_audio(silence_files["mp3"], path.parent, path.name, TagSet(**tags))

    yield type("Env", (), {"db": db, "settings": settings, "root": collection, "index": index, "add": add,
                           "events": events, "prints": prints, "tmp": tmp_path})
    index.stop()
    bus.close()
    db.close()


def scanned(env):
    env.index.rescan()
    assert env.index.wait_idle()
    return env.index.status()


class TestIndex:
    def test_scan_and_check(self, env):
        env.add("Zivert/Vinyl #2 (2021)/03 - Beverly Hills.mp3", title="Beverly Hills", artist="Zivert",
                album="Vinyl #2")
        env.add("@eaDir/junk.mp3", title="Beverly Hills", artist="Zivert")
        env.index.start()
        status = scanned(env)
        assert status.state == "ready" and status.tracks == 1 and status.scanned_at
        found = env.index.check([("e1", TagGuess(title="Beverly Hills", artist="Zivert", album="Vinyl #2")),
                                 ("e2", TagGuess(title="Life", artist="Zivert"))])
        assert [(item.entry_id, item.same_album) for item in found] == [("e1", True)]
        assert found[0].path == str(Path("Zivert/Vinyl #2 (2021)/03 - Beverly Hills.mp3"))
        assert any(event["type"] == "collection" for event in env.events)

    def test_rescan_sees_new_and_removed_files(self, env):
        old = env.add("Sade/Sade - Smooth Operator.mp3", title="Smooth Operator", artist="Sade")
        env.index.start()
        scanned(env)
        old.unlink()
        env.add("Sting/Sting - Desert Rose.mp3", title="Desert Rose", artist="Sting")
        scanned(env)
        assert env.index.check([("a", TagGuess(title="Smooth Operator", artist="Sade"))]) == []
        assert len(env.index.check([("b", TagGuess(title="Desert Rose", artist="Sting"))])) == 1

    def test_unavailable_keeps_last_known_state(self, env):
        env.add("Sade/Sade - Smooth Operator.mp3", title="Smooth Operator", artist="Sade")
        env.index.start()
        scanned(env)
        env.root.rename(env.tmp / "offline")
        status = scanned(env)
        assert status.state == "unavailable" and "не отвечает" in status.message
        assert len(env.index.check([("a", TagGuess(title="Smooth Operator", artist="Sade"))])) == 1

    def test_other_collection_forgets_old_rows(self, env):
        env.add("Sade/Sade - Smooth Operator.mp3", title="Smooth Operator", artist="Sade")
        env.index.start()
        scanned(env)
        other = env.tmp / "Other"
        other.mkdir()
        env.settings.update({"library": {"collection": str(other)}})
        env.index.settings_changed()
        assert scanned(env).tracks == 0
        env.settings.update({"library": {"collection": None}})
        env.index.settings_changed()
        assert env.index.status().state == "off"
        assert env.db.query_one("SELECT COUNT(*) AS n FROM collection_files")["n"] == 0

    def test_same_recording_by_fingerprint(self, env):
        env.add("Каста/Каста - Вокруг шум 11.mp3", title="Вокруг шум", artist="Каста")
        env.add("Каста/Каста - Другая 22.mp3", title="Другая", artist="Каста")
        env.index.start()
        scanned(env)
        fresh = env.tmp / "inbox" / "Kasta - Vokrug shum 11.mp3"
        target = env.root / "Каста" / "Singles" / "Kasta - Vokrug shum.mp3"
        found = env.index.same_recording(fresh, target, env.root, "Kasta", None)
        assert found is not None and found.title == "Вокруг шум"
        other = env.tmp / "inbox" / "Kasta - New 33.mp3"
        assert env.index.same_recording(other, target, env.root, "Kasta", None) is None
        # Отпечатки медиатеки считаются один раз и дальше берутся из базы.
        before = list(env.prints.calls)
        env.index.same_recording(other, target, env.root, "Kasta", None)
        assert [name for name in env.prints.calls[len(before):] if "Каста" in name] == []

    def test_same_recording_needs_fpcalc(self, env, tmp_path):
        env.add("Sade/Sade - Smooth Operator 1.mp3", title="Smooth Operator", artist="Sade")
        env.index.fingerprinter = lambda: None
        env.index.start()
        scanned(env)
        fresh = tmp_path / "Sade - Smooth Operator 1.mp3"
        assert env.index.same_recording(fresh, env.root / "Sade" / "x.mp3", env.root, "Sade", None) is None


class TestSettings:
    def test_collection_path_is_cleaned(self):
        settings = Settings.model_validate({"library": {"collection": "  \\\\192.168.1.131\\KoelMusic\\  "}})
        assert settings.library.collection == "\\\\192.168.1.131\\KoelMusic"
        assert Settings.model_validate({"library": {"collection": "D:\\"}}).library.collection == "D:\\"
        assert Settings.model_validate({"library": {"collection": " "}}).library.collection is None

    def test_relative_collection_rejected(self):
        with pytest.raises(ValueError):
            Settings.model_validate({"library": {"collection": "Music"}})

    def test_collection_inside_inbox_rejected(self, tmp_path):
        settings = Settings.model_validate(
            {"library": {"root": str(tmp_path), "collection": str(tmp_path / "_inbox" / "x")}})
        assert "входящих" in check_library(settings)
        settings.library.collection = str(tmp_path)
        assert check_library(settings) is None
