"""Общие мелочи: время и сравнение путей."""

from __future__ import annotations

import os
from pathlib import Path

from mymusic.util import norm, now, real, within


def test_now_is_second_precision():
    stamp = now()
    assert len(stamp) == len("2026-01-01T00:00:00")
    assert "T" in stamp and "." not in stamp


def test_within_matches_root_and_children(tmp_path):
    root = tmp_path / "Music"
    root.mkdir()
    assert within(root / "a.mp3", root)
    assert within(root, root)
    assert within(str(root) + os.sep, root)
    assert not within(tmp_path / "Other" / "a.mp3", root)
    # Похожее имя папки не должно считаться вложенностью.
    assert not within(tmp_path / "Music2" / "a.mp3", root)


def test_norm_is_case_and_separator_insensitive(tmp_path):
    assert norm(str(tmp_path / "A.mp3")) == norm(str(tmp_path / "a.mp3").upper())


def test_real_resolves_junction(tmp_path):
    target = tmp_path / "target"
    target.mkdir()
    (target / "a.mp3").write_bytes(b"x")
    link = tmp_path / "link"
    try:
        os.symlink(target, link, target_is_directory=True)
    except (OSError, NotImplementedError):
        # Без прав на ссылки проверка всё равно должна возвращать абсолютный путь.
        assert real(target / "a.mp3").is_absolute()
        return
    assert real(link / "a.mp3") == real(target / "a.mp3")
    assert within(real(link / "a.mp3"), target)
    assert not within(real(link / "a.mp3"), tmp_path / "elsewhere")


def test_real_of_plain_path(tmp_path):
    path = Path(tmp_path / "x.mp3")
    assert real(path) == path
