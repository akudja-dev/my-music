"""Логи бэкенда: файл с ротацией и маскировка ключей."""

from __future__ import annotations

import logging
import logging.handlers
import threading
from pathlib import Path
from typing import Optional

FORMAT = "%(asctime)s %(levelname)-7s %(name)s: %(message)s"
NOISY = ("urllib3", "asyncio", "multipart", "httpcore", "httpx", "websockets")


class SecretMasker(logging.Filter):
    """Заменяет известные секреты в записях лога на ***."""

    def __init__(self) -> None:
        super().__init__()
        self._secrets: set[str] = set()
        self._lock = threading.Lock()

    def add(self, value: Optional[str]) -> None:
        # Короткие строки маскировать опасно: они встречаются в обычном тексте.
        if value and len(value) >= 6:
            with self._lock:
                self._secrets.add(value)

    def filter(self, record: logging.LogRecord) -> bool:
        with self._lock:
            secrets = list(self._secrets)
        if not secrets:
            return True
        message = record.getMessage()
        masked = message
        for secret in secrets:
            masked = masked.replace(secret, "***")
        if masked != message:
            record.msg = masked
            record.args = None
        return True


MASKER = SecretMasker()


def setup_logging(log_dir: Path, verbose: bool = False) -> None:
    """Пишет подробный лог в файл с ротацией; с verbose ещё и в консоль."""
    log_dir.mkdir(parents=True, exist_ok=True)
    formatter = logging.Formatter(FORMAT)
    file_handler = logging.handlers.RotatingFileHandler(
        log_dir / "backend.log", maxBytes=5_000_000, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(formatter)
    file_handler.addFilter(MASKER)
    handlers: list[logging.Handler] = [file_handler]
    if verbose:
        stream = logging.StreamHandler()
        stream.setFormatter(formatter)
        stream.addFilter(MASKER)
        handlers.append(stream)
    logging.basicConfig(level=logging.DEBUG, handlers=handlers, force=True)
    for name in NOISY:
        logging.getLogger(name).setLevel(logging.WARNING)
