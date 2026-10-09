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
