"""Запуск бэкенда отдельным процессом."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time

import httpx

from mymusic.openapi import export_openapi

TOKEN = "main-test-token-123456"


def start(tmp_path, extra_env=None, args=()):
    env = dict(os.environ)
    env.pop("MYMUSIC_TOKEN", None)
    env.update(extra_env or {})
    return subprocess.Popen(
        [sys.executable, "-m", "mymusic", "--port", "0", "--data-dir", str(tmp_path / "data"), *args],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, text=True, encoding="utf-8",
    )


def read_ready(process, timeout=60):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        line = process.stdout.readline()
        if line.startswith("MYMUSIC_READY "):
            return json.loads(line.split(" ", 1)[1])
        if not line and process.poll() is not None:
            break
    raise AssertionError(f"нет строки готовности: {process.stderr.read()}")


def test_without_token_exits_with_2(tmp_path):
    process = start(tmp_path)
    assert process.wait(60) == 2


def test_ready_line_health_and_restart(tmp_path):
    process = start(tmp_path, {"MYMUSIC_TOKEN": TOKEN})
    try:
        ready = read_ready(process)
        base = f"http://127.0.0.1:{ready['port']}"
        headers = {"Authorization": f"Bearer {TOKEN}"}
        health = httpx.get(f"{base}/api/health", headers=headers, timeout=30)
        assert health.status_code == 200 and health.json()["pid"] == ready["pid"]
        assert httpx.get(f"{base}/api/health", timeout=30).status_code == 401
        assert httpx.post(f"{base}/api/system/restart", headers=headers, timeout=30).json() == {"ok": True}
        assert process.wait(60) == 75
    finally:
        if process.poll() is None:
            process.kill()


def test_parent_watchdog(tmp_path):
    parent = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
    process = start(tmp_path, {"MYMUSIC_TOKEN": TOKEN, "MYMUSIC_PARENT_PID": str(parent.pid)})
    try:
        read_ready(process)
        parent.kill()
        parent.wait(10)
        assert process.wait(30) == 0
    finally:
        for proc in (process, parent):
            if proc.poll() is None:
                proc.kill()


def test_export_openapi(tmp_path):
    target = tmp_path / "openapi.json"
    schema = export_openapi(target)
    assert "/api/probe" in schema["paths"]
    assert "/api/organize/decisions" in schema["paths"]
    assert json.loads(target.read_text(encoding="utf-8"))["info"]["title"] == "My Music"
