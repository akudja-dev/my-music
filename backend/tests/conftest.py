"""Общие фикстуры тестов бэкенда."""

from __future__ import annotations

import pytest

from mymusic.paths import AppPaths

TOKEN = "test-token-0123456789"


@pytest.fixture()
def token() -> str:
    return TOKEN


@pytest.fixture()
def paths(tmp_path) -> AppPaths:
    return AppPaths(tmp_path / "data").ensure()


@pytest.fixture()
def ctx(paths):
    from mymusic.context import build_context
    from mymusic.keystore import MemorySecretStore
    from mymusic.settings import Settings

    context = build_context(
        paths,
        TOKEN,
        secrets=MemorySecretStore(),
        settings_defaults=Settings,
        which=lambda name: None,
        version_of=lambda cmd: None,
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
