"""Пути данных приложения и логи."""

from __future__ import annotations

import logging

import pytest

from mymusic.logs import MASKER, SecretMasker, setup_logging
from mymusic.paths import AppPaths, default_root


def test_ensure_creates_tree(tmp_path):
    paths = AppPaths(tmp_path / "data").ensure()
    for folder in (paths.root, paths.musictidy, paths.packages, paths.tools,
                   paths.preview_cache, paths.logs):
        assert folder.is_dir()
    assert paths.db == tmp_path / "data" / "app.db"
    assert paths.packages == tmp_path / "data" / "runtime" / "packages"


def test_default_root_uses_localappdata(monkeypatch, tmp_path):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    assert default_root() == tmp_path / "MyMusic"


def test_masker_hides_secrets():
    masker = SecretMasker()
    masker.add("supersecret42")
    record = logging.LogRecord("x", logging.INFO, __file__, 1, "key=%s", ("supersecret42",), None)
    masker.filter(record)
    assert record.getMessage() == "key=***"


def test_short_values_are_not_masked():
    masker = SecretMasker()
    masker.add("abc")
    record = logging.LogRecord("x", logging.INFO, __file__, 1, "abc", None, None)
    masker.filter(record)
    assert record.getMessage() == "abc"


@pytest.fixture()
def restore_root_logging():
    root = logging.getLogger()
    saved = list(root.handlers), root.level
    names = ("mymusic", "uvicorn", "uvicorn.error", "keyring", "keyring.backend", "PIL",
             "win32ctypes", "musictidy", "musictidy.net", "urllib3", "asyncio", "websockets")
    levels = {name: logging.getLogger(name).level for name in names}
    yield
    for handler in list(root.handlers):
        root.removeHandler(handler)
        handler.close()
    for handler in saved[0]:
        root.addHandler(handler)
    root.setLevel(saved[1])
    for name, level in levels.items():
        logging.getLogger(name).setLevel(level)


def test_setup_logging_writes_masked_file(tmp_path, restore_root_logging):
    setup_logging(tmp_path)
    MASKER.add("tokenvalue123")
    logging.getLogger("mymusic.test").warning("value tokenvalue123 here")
    for handler in logging.getLogger().handlers:
        handler.flush()
    text = (tmp_path / "backend.log").read_text(encoding="utf-8")
    assert "value *** here" in text
    assert "tokenvalue123" not in text


def test_own_code_is_verbose_and_libraries_are_quiet(tmp_path, restore_root_logging):
    setup_logging(tmp_path)
    # PING/PONG uvicorn и бэкенды keyring иначе заливают файл отладкой.
    assert logging.getLogger().level == logging.INFO
    assert logging.getLogger("mymusic.downloads").getEffectiveLevel() == logging.DEBUG
    for name in ("uvicorn", "uvicorn.error", "keyring.backend", "PIL", "musictidy.net"):
        assert logging.getLogger(name).getEffectiveLevel() == logging.WARNING


def test_proxy_password_is_masked():
    from mymusic.logs import proxy_secrets

    masker = SecretMasker()
    for secret in proxy_secrets("socks5://user:pass123456@127.0.0.1:1080"):
        masker.add(secret)
    record = logging.LogRecord("x", logging.INFO, __file__, 1,
                               "proxy socks5://user:pass123456@127.0.0.1:1080", None, None)
    masker.filter(record)
    assert "pass123456" not in record.getMessage()
    assert proxy_secrets(None) == []
    assert proxy_secrets("http://127.0.0.1:8080") == []
