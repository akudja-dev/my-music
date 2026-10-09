"""Ключи API: диспетчер учётных данных Windows и импорт из .env music-tidy."""

from __future__ import annotations

import threading
from pathlib import Path
from typing import Optional, Protocol

SECRET_NAMES = ("lastfm_api_key", "acoustid_api_key")
ENV_NAMES = {"LASTFM_API_KEY": "lastfm_api_key", "ACOUSTID_API_KEY": "acoustid_api_key"}
SERVICE = "MyMusic"


class SecretStore(Protocol):
    def get(self, name: str) -> Optional[str]: ...

    def set(self, name: str, value: Optional[str]) -> None: ...


class KeyringSecretStore:
    """Ключи в диспетчере учётных данных Windows через keyring."""

    def __init__(self, service: str = SERVICE) -> None:
        self.service = service

    def get(self, name: str) -> Optional[str]:
        import keyring
        from keyring.errors import KeyringError

        try:
            value = keyring.get_password(self.service, name)
        except KeyringError:
            return None
        return value or None

    def set(self, name: str, value: Optional[str]) -> None:
        import keyring
        from keyring.errors import PasswordDeleteError

        if value:
            keyring.set_password(self.service, name, value)
            return
        try:
            keyring.delete_password(self.service, name)
        except (PasswordDeleteError, KeyError):
            pass


class MemorySecretStore:
    """Ключи в памяти: для тестов."""

    def __init__(self, initial: Optional[dict[str, str]] = None) -> None:
        self._data = dict(initial or {})
        self._lock = threading.Lock()

    def get(self, name: str) -> Optional[str]:
        with self._lock:
            return self._data.get(name) or None

    def set(self, name: str, value: Optional[str]) -> None:
        with self._lock:
            if value:
                self._data[name] = value
            else:
                self._data.pop(name, None)


def validate_name(name: str) -> None:
    if name not in SECRET_NAMES:
        raise KeyError(f"неизвестный ключ: {name}")


def secrets_status(store: SecretStore) -> dict[str, bool]:
    return {name: bool(store.get(name)) for name in SECRET_NAMES}


def discover_env_file() -> Optional[Path]:
    """.env проекта music-tidy, если пакет стоит из исходников."""
    try:
        from musictidy.config import PROJECT_ROOT
    except ImportError:
        return None
    path = PROJECT_ROOT / ".env"
    return path if path.is_file() else None


def import_env(store: SecretStore, path: Path) -> list[str]:
    """Переносит непустые ключи из .env в хранилище. Возвращает имена перенесённых."""
    from dotenv import dotenv_values

    values = dotenv_values(path)
    imported: list[str] = []
    for env_name, secret_name in ENV_NAMES.items():
        value = (values.get(env_name) or "").strip()
        if value:
            store.set(secret_name, value)
            imported.append(secret_name)
    return imported
