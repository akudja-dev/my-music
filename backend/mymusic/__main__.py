"""Запуск бэкенда: python -m mymusic.

Оболочка Tauri передаёт токен в MYMUSIC_TOKEN и свой PID в
MYMUSIC_PARENT_PID, читает из stdout строку MYMUSIC_READY с портом.
Код выхода 75 означает просьбу перезапустить бэкенд.
"""

from __future__ import annotations

import argparse
import ctypes
import json
import logging
import os
import secrets
import socket
import sys
import threading
import time
from functools import lru_cache
from pathlib import Path
from typing import Optional

from .paths import AppPaths, default_root

log = logging.getLogger("mymusic.main")


def parse_args(argv: Optional[list[str]]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(prog="mymusic", description="Бэкенд My Music")
    parser.add_argument("--port", type=int, default=0, help="порт на 127.0.0.1, 0 значит любой свободный")
    parser.add_argument("--data-dir", help="папка данных, по умолчанию %%LOCALAPPDATA%%\\MyMusic")
    parser.add_argument("--dev", action="store_true", help="режим разработки: токен можно задать флагом")
    parser.add_argument("--token", help="токен API, только вместе с --dev")
    parser.add_argument("--verbose", action="store_true", help="лог ещё и в консоль")
    parser.add_argument("--openapi", help="записать схему OpenAPI в файл и выйти")
    return parser.parse_args(argv)


def parent_alive(pid: int) -> bool:
    if sys.platform == "win32":
        kernel32 = _kernel32()
        synchronize = 0x00100000
        handle = kernel32.OpenProcess(synchronize, False, pid)
        if not handle:
            return False
        try:
            return kernel32.WaitForSingleObject(handle, 0) == 0x102  # WAIT_TIMEOUT
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


@lru_cache(maxsize=1)
def _kernel32():
    """Без restype ctypes возвращает c_int и урезает 64-битный HANDLE."""
    from ctypes import wintypes

    lib = ctypes.windll.kernel32
    lib.OpenProcess.restype = wintypes.HANDLE
    lib.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
    lib.WaitForSingleObject.restype = wintypes.DWORD
    lib.WaitForSingleObject.argtypes = (wintypes.HANDLE, wintypes.DWORD)
    lib.CloseHandle.argtypes = (wintypes.HANDLE,)
    return lib


def watch_parent(pid: int, on_gone) -> None:
    def loop() -> None:
        while parent_alive(pid):
            time.sleep(2)
        log.warning("родительский процесс %s завершился, бэкенд останавливается", pid)
        on_gone()

    threading.Thread(target=loop, name="parent-watchdog", daemon=True).start()


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    if args.openapi:
        from .openapi import export_openapi

        export_openapi(Path(args.openapi))
        return 0

    paths = AppPaths(Path(args.data_dir) if args.data_dir else default_root()).ensure()
    # Свежий yt-dlp из папки данных должен встать в sys.path до первого импорта.
    from .ytdlp_runtime import RuntimePackages

    runtime = RuntimePackages(paths.packages)
    runtime.activate()

    from .logs import setup_logging

    setup_logging(paths.logs, verbose=args.verbose)
    token = os.environ.get("MYMUSIC_TOKEN") or (args.token if args.dev else None)
    if not token and args.dev:
        token = secrets.token_hex(16)
        print(f"MYMUSIC_TOKEN {token}", flush=True)
    if not token:
        print("нужен токен в переменной MYMUSIC_TOKEN", file=sys.stderr)
        return 2

    import uvicorn

    from .app import create_app
    from .context import DEFAULT_ORIGINS, build_context

    extra = {item.strip() for item in os.environ.get("MYMUSIC_ORIGINS", "").split(",") if item.strip()}
    ctx = build_context(paths, token, origins=frozenset(DEFAULT_ORIGINS | extra), runtime=runtime)
    app = create_app(ctx)

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.bind(("127.0.0.1", args.port))
    sock.listen(128)
    port = sock.getsockname()[1]

    config = uvicorn.Config(app, log_config=None, access_log=False, lifespan="on", ws="websockets-sansio")
    server = uvicorn.Server(config)
    exit_code = {"value": 0}

    def request_exit(code: int) -> None:
        exit_code["value"] = code
        server.should_exit = True

    ctx.exit_handler = request_exit
    parent = os.environ.get("MYMUSIC_PARENT_PID")
    if parent and parent.isdigit():
        watch_parent(int(parent), lambda: request_exit(0))

    log.info("бэкенд слушает 127.0.0.1:%s", port)
    # Сокет уже слушает: подключения до старта сервера подождут в очереди.
    print(f"MYMUSIC_READY {json.dumps({'port': port, 'pid': os.getpid()})}", flush=True)
    try:
        server.run(sockets=[sock])
    finally:
        ctx.bus.close()
        ctx.db.close()
    return exit_code["value"]


if __name__ == "__main__":
    raise SystemExit(main())
