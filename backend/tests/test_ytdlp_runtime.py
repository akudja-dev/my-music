"""Обновляемые пакеты yt-dlp."""

from __future__ import annotations

import sys

import pytest
from fakes import FakePyPI, make_wheel

from mymusic.ytdlp_runtime import RuntimePackages, UpdateError, runtime_info

STABLE = "2099.1.1"
NIGHTLY = "2099.2.1.120000.dev0"


def pypi(extra_ytdlp: dict[str, bytes] | None = None) -> FakePyPI:
    ytdlp = {STABLE: make_wheel("yt-dlp", STABLE), NIGHTLY: make_wheel("yt-dlp", NIGHTLY)}
    ytdlp.update(extra_ytdlp or {})
    return FakePyPI({"yt-dlp": ytdlp, "yt-dlp-ejs": {"0.9.0": make_wheel("yt-dlp-ejs", "0.9.0")}})


@pytest.fixture()
def clean_sys_path():
    saved = list(sys.path)
    yield
    sys.path[:] = saved


def runtime(tmp_path, fake: FakePyPI) -> RuntimePackages:
    return RuntimePackages(tmp_path / "packages", fetch_json=fake.fetch_json, fetch_bytes=fake.fetch_bytes)


def test_latest_stable_skips_prerelease(tmp_path):
    packages = runtime(tmp_path, pypi())
    assert packages.latest("yt-dlp", "stable")[0] == STABLE
    assert packages.latest("yt-dlp", "nightly")[0] == NIGHTLY
    assert packages.latest("yt-dlp-ejs", "nightly")[0] == "0.9.0"


def test_check(tmp_path):
    packages = runtime(tmp_path, pypi())
    info = packages.check("stable", "2026.08.19")
    assert info.to_dict() == {"current": "2026.08.19", "latest": STABLE, "available": True, "channel": "stable"}
    assert packages.check("stable", STABLE).available is False


def test_install_and_activate(tmp_path, clean_sys_path):
    packages = runtime(tmp_path, pypi())
    assert packages.activate() is None
    versions = packages.install("stable")
    assert versions == {"yt-dlp": STABLE, "yt-dlp-ejs": "0.9.0"}
    folder = packages.active_dir()
    assert (folder / "yt_dlp" / "__init__.py").exists()
    assert (folder / "yt_dlp_ejs" / "__init__.py").exists()
    assert packages.activate() == folder
    assert sys.path[0] == str(folder)


def test_checksum_mismatch_keeps_pointer(tmp_path):
    fake = pypi()
    fake.corrupt = True
    packages = runtime(tmp_path, fake)
    with pytest.raises(UpdateError):
        packages.install("stable")
    assert packages.pointer() is None
    assert not [p for p in (tmp_path / "packages").iterdir() if p.is_dir()]


def test_zip_slip_rejected(tmp_path):
    evil = make_wheel("yt-dlp", "2100.1.1", extra={"../evil.py": "x = 1"})
    packages = runtime(tmp_path, pypi({"2100.1.1": evil}))
    with pytest.raises(UpdateError):
        packages.install("stable")
    assert packages.pointer() is None
    assert not (tmp_path / "evil.py").exists()


def test_prune_keeps_current_and_previous(tmp_path):
    packages = runtime(tmp_path, pypi())
    for _ in range(3):
        packages.install("stable")
    sets = [p for p in (tmp_path / "packages").iterdir() if p.is_dir() and p.name.startswith("set-")]
    assert len(sets) == 2


def test_runtime_info_pending_restart(tmp_path):
    packages = runtime(tmp_path, pypi())
    packages.install("stable")
    info = runtime_info(packages, "stable")
    assert info["installed"] == STABLE
    assert info["pending_restart"] is True
    assert info["version"]
