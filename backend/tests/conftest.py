"""Общие фикстуры тестов бэкенда."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

from mymusic.paths import AppPaths

TOKEN = "test-token-0123456789"

FORMAT_ARGS = {
    "mp3": ["-c:a", "libmp3lame", "-q:a", "9"],
    "m4a": ["-c:a", "aac", "-b:a", "64k"],
    "opus": ["-c:a", "libopus", "-b:a", "32k"],
    "flac": ["-c:a", "flac"],
}


@pytest.fixture()
def token() -> str:
    return TOKEN


@pytest.fixture()
def paths(tmp_path) -> AppPaths:
    return AppPaths(tmp_path / "data").ensure()


@pytest.fixture(autouse=True)
def event_schema_guard(request, monkeypatch):
    """Каждое событие, опубликованное в тесте, должно совпадать со схемой из OpenAPI."""
    from mymusic.event_schemas import validate_event
    from mymusic.events import EventBus

    problems: list[str] = []
    if request.node.get_closest_marker("any_events"):
        yield problems
        return
    deliver = EventBus._deliver

    def checked(self, message):
        problem = validate_event(message)
        if problem:
            problems.append(problem)
        deliver(self, message)

    monkeypatch.setattr(EventBus, "_deliver", checked)
    yield problems
    assert not problems, "события не по схеме:\n" + "\n".join(problems)


@pytest.fixture(scope="session")
def silence_files(tmp_path_factory) -> dict[str, Path]:
    """Двухсекундная тишина в нескольких форматах."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        pytest.skip("ffmpeg не найден в PATH")
    folder = tmp_path_factory.mktemp("silence")
    created: dict[str, Path] = {}
    for extension, args in FORMAT_ARGS.items():
        target = folder / f"sample.{extension}"
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
                   "-i", "anullsrc=r=44100:cl=stereo", "-t", "2", *args, str(target)]
        if subprocess.run(command, capture_output=True).returncode == 0 and target.exists():
            created[extension] = target
    if "mp3" not in created:
        pytest.skip("ffmpeg не смог создать тестовые файлы")
    return created


def offline_settings():
    """Настройки тестов API: без автоорганизации, чтобы загрузки не запускали опознание."""
    from mymusic.settings import Settings

    settings = Settings()
    settings.organize.auto_organize = False
    return settings


@pytest.fixture()
def ctx(paths):
    from fakes import FakeYTMusicClient
    from organize_fakes import TitleIdentifier, engine_factory

    from mymusic.context import build_context
    from mymusic.downloads.sponsorblock import SponsorBlockGate
    from mymusic.keystore import MemorySecretStore

    context = build_context(
        paths,
        TOKEN,
        secrets=MemorySecretStore(),
        settings_defaults=offline_settings,
        which=lambda name: None,
        version_of=lambda cmd: None,
        ytmusic_factory=lambda proxies=None: FakeYTMusicClient(),
        retry_delays=(0.01, 0.01),
        download_poll=0.02,
        sponsorblock_gate=SponsorBlockGate(get=lambda url, **kwargs: object()),
        engine_factory=engine_factory(TitleIdentifier()),
    )
    context.http_json = lambda url, params: None
    context.exit_codes = []
    context.exit_handler = context.exit_codes.append
    yield context
    context.bus.close()
    context.db.close()


@pytest.fixture()
def client(ctx):
    from fastapi.testclient import TestClient

    from mymusic.app import create_app

    with TestClient(create_app(ctx), headers={"Authorization": f"Bearer {TOKEN}"}) as test_client:
        yield test_client
