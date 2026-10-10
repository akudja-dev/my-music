"""Подделки для тестов организации: опознание без сети."""

from __future__ import annotations

import dataclasses
import shutil
import time
from pathlib import Path
from typing import Optional

from musictidy.engine import Engine
from musictidy.models import MBTrack, ReleaseMatch, TagSet
from musictidy.tags import write_file

PF = "Pink Floyd"


def release(rid: str, title: str = "Animals", score: float = 0.95, track_title: str = "Dogs",
            date: str = "1977") -> ReleaseMatch:
    return ReleaseMatch(
        release_id=rid, releasegroup_id=f"g-{rid}", title=title, artist=PF, artist_id="a", date=date,
        country="GB", status="Official", track_count=1, score=score, mapping={0: 0},
        tracks=[MBTrack(position=1, disc=1, title=track_title, length_ms=2000, recording_id="rec",
                        artist=PF, artist_id="a")],
    )


class TitleIdentifier:
    """Кандидаты по названию первого трека группы; delay имитирует работу сети."""

    def __init__(self, by_title: Optional[dict] = None, delay: float = 0.0) -> None:
        self.by_title = by_title or {}
        self.fetched: dict[str, ReleaseMatch] = {}
        self.delay = delay
        self.calls: list[str] = []

    def identify(self, candidate):
        title = candidate.tracks[0].tags.title
        self.calls.append(title)
        if self.delay:
            time.sleep(self.delay)
        return [dataclasses.replace(match) for match in self.by_title.get(title, [])]

    def fetch_release(self, release_id, candidate):
        return self.fetched.get(release_id)


def engine_factory(fake: TitleIdentifier):
    def make(config, **kwargs):
        engine = Engine(config, **kwargs)
        engine.identifier = fake
        engine._text_identifier = lambda: fake
        return engine

    return make


def put_audio(source: Path, folder: Path, name: str, tags: TagSet) -> Path:
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / name
    shutil.copy(source, target)
    write_file(target, tags)
    return target
