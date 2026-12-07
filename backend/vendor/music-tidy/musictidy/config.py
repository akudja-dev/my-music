"""Конфигурация: config.toml плюс учётные данные из .env."""

from __future__ import annotations

import os
import tomllib
from dataclasses import dataclass, field, fields, is_dataclass
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG_PATH = PROJECT_ROOT / "config.toml"
WORK_DIRNAME = ".musictidy"

DEFAULT_CONFIG_TOML = """# Настройки music-tidy. Файл создан автоматически, правьте под себя.

[paths]
# Шаблоны. Доступные поля: albumartist, artist, album, title, year, date,
# track, disc, genre, albumtype, country, label, catalognumber.
album_dir       = "{albumartist}/{album} ({year})"
compilation_dir = "Various Artists/{album} ({year})"
track_file      = "{track:02d} - {title}"
multidisc_file  = "{disc}-{track:02d} - {title}"
loose_dir       = "{albumartist}/Singles"
loose_file      = "{artist} - {title}"
unsorted_dir    = "_unsorted"

[matching]
# Выше auto_accept применяем без вопросов, ниже ask_below вообще не трогаем.
auto_accept        = 0.85
ask_below          = 0.55
duration_tolerance = 7
max_candidates     = 8
use_fingerprint    = true
# Опознание только по акустическому отпечатку: теги и имена файлов
# в поиске не участвуют вообще. Медленнее, но не выдумывает названия.
fingerprint_only     = false
# Минимальный score ответа AcoustID, ниже которого совпадение не берём.
fingerprint_min_score = 0.85
prefer_countries   = ["XW", "XE", "US", "GB", "RU", "DE", "JP"]

[covers]
embed           = true
save_file       = true
filename        = "cover.jpg"
# false пропускает Cover Art Archive: его картинки лежат на archive.org,
# а он открывается не из каждой сети. Обложки тогда берутся из Deezer и iTunes.
cover_art_archive = true
artist_image    = true
artist_filename = "artist.jpg"
# true встраивает фото исполнителя в файлы рядом с обложкой (кроме M4A).
embed_artist_image = false
min_size        = 500
max_size        = 1200
jpeg_quality    = 90
# true заменяет встроенную обложку официальной, даже если она крупная.
replace_existing = false

[behavior]
workers            = 4
cleanup_empty_dirs = true
lastfm_genres      = true
backup_art         = true
min_album_tracks   = 2
# Неопознанные файлы по умолчанию остаются на месте и попадают только в отчёт.
# true перекладывает их в папку unsorted_dir.
move_unmatched     = false
extensions = [".mp3", ".flac", ".m4a", ".mp4", ".ogg", ".oga", ".opus", ".wma", ".wav", ".aiff", ".aif"]
skip_dirs  = [".musictidy", "_unsorted", "$RECYCLE.BIN", "System Volume Information"]

[network]
timeout        = 40
retries        = 3
cache_days     = 30
contact_email  = "akudjau@gmail.com"
"""


@dataclass
class PathsConfig:
    album_dir: str = "{albumartist}/{album} ({year})"
    compilation_dir: str = "Various Artists/{album} ({year})"
    track_file: str = "{track:02d} - {title}"
    multidisc_file: str = "{disc}-{track:02d} - {title}"
    loose_dir: str = "{albumartist}/Singles"
    loose_file: str = "{artist} - {title}"
    unsorted_dir: str = "_unsorted"
    # Папка с тем же именем в другом регистре или письменности берётся существующая.
    reuse_existing_dirs: bool = False


@dataclass
class MatchingConfig:
    auto_accept: float = 0.85
    ask_below: float = 0.55
    duration_tolerance: int = 7
    max_candidates: int = 8
    use_fingerprint: bool = True
    fingerprint_only: bool = False
    fingerprint_min_score: float = 0.85
    prefer_countries: list[str] = field(
        default_factory=lambda: ["XW", "XE", "US", "GB", "RU", "DE", "JP"]
    )


@dataclass
class CoversConfig:
    embed: bool = True
    save_file: bool = True
    filename: str = "cover.jpg"
    # Спрашивать ли Cover Art Archive: он отдаёт картинки с archive.org,
    # который открывается не из каждой сети.
    cover_art_archive: bool = True
    artist_image: bool = True
    artist_filename: str = "artist.jpg"
    # Встраивать фото исполнителя в файлы картинкой с типом «исполнитель».
    embed_artist_image: bool = False
    min_size: int = 500
    max_size: int = 1200
    jpeg_quality: int = 90
    # Заменять встроенную обложку официальной, даже если она крупная.
    # Нужно для свежескачанного: там встроена миниатюра ролика, а не
    # обложка альбома.
    replace_existing: bool = False


@dataclass
class BehaviorConfig:
    workers: int = 4
    cleanup_empty_dirs: bool = True
    lastfm_genres: bool = True
    backup_art: bool = True
    min_album_tracks: int = 2
    move_unmatched: bool = False
    extensions: list[str] = field(
        default_factory=lambda: [
            ".mp3", ".flac", ".m4a", ".mp4", ".ogg", ".oga",
            ".opus", ".wma", ".wav", ".aiff", ".aif",
        ]
    )
    skip_dirs: list[str] = field(
        default_factory=lambda: [
            ".musictidy", "_unsorted", "$RECYCLE.BIN", "System Volume Information",
        ]
    )


@dataclass
class NetworkConfig:
    timeout: int = 40
    retries: int = 3
    cache_days: int = 30
    contact_email: str = "music-tidy@localhost"


@dataclass
class Credentials:
    lastfm_api_key: str = ""
    lastfm_api_secret: str = ""
    acoustid_api_key: str = ""
    mb_client_id: str = ""
    mb_client_secret: str = ""

    @property
    def has_lastfm(self) -> bool:
        return bool(self.lastfm_api_key)

    @property
    def has_acoustid(self) -> bool:
        return bool(self.acoustid_api_key)


@dataclass
class Config:
    paths: PathsConfig = field(default_factory=PathsConfig)
    matching: MatchingConfig = field(default_factory=MatchingConfig)
    covers: CoversConfig = field(default_factory=CoversConfig)
    behavior: BehaviorConfig = field(default_factory=BehaviorConfig)
    network: NetworkConfig = field(default_factory=NetworkConfig)
    credentials: Credentials = field(default_factory=Credentials)
    config_path: Path = DEFAULT_CONFIG_PATH
    # Рабочая папка (кэш, журналы, выбор) и папка с fpcalc. CLI держит их
    # рядом с пакетом, GUI передаёт свои.
    work_dir: Path = field(default_factory=lambda: PROJECT_ROOT / WORK_DIRNAME)
    bin_dir: Path = field(default_factory=lambda: PROJECT_ROOT / "bin")

    # Заполняется из аргументов командной строки.
    dry_run: bool = True
    assume_yes: bool = False
    use_covers: bool = True
    use_lastfm: bool = True
    use_fingerprint: bool = True
    fingerprint_only: bool = False
    # Только чистка имён по локальным данным, без единого запроса в сеть.
    rename_only: bool = False
    remember_choices: bool = True
    verbose: bool = False

    @property
    def user_agent(self) -> str:
        from . import __version__

        return f"music-tidy/{__version__} ( {self.network.contact_email} )"


def _apply_section(target: Any, data: dict[str, Any]) -> None:
    """Переносит значения из TOML в датакласс, игнорируя лишние ключи."""
    known = {f.name: f for f in fields(target)}
    for key, value in data.items():
        if key not in known:
            continue
        setattr(target, key, value)


def ensure_config_file(path: Path = DEFAULT_CONFIG_PATH) -> Path:
    """Создаёт config.toml с настройками по умолчанию, если его нет."""
    if not path.exists():
        path.write_text(DEFAULT_CONFIG_TOML, encoding="utf-8")
    return path


def load_credentials() -> Credentials:
    """Читает ключи из .env и переменных окружения."""
    env_path = PROJECT_ROOT / ".env"
    if env_path.exists():
        load_dotenv(env_path, override=False)
    return Credentials(
        lastfm_api_key=os.getenv("LASTFM_API_KEY", "").strip(),
        lastfm_api_secret=os.getenv("LASTFM_API_SECRET", "").strip(),
        acoustid_api_key=os.getenv("ACOUSTID_API_KEY", "").strip(),
        mb_client_id=os.getenv("MUSICBRAINZ_CLIENT_ID", "").strip(),
        mb_client_secret=os.getenv("MUSICBRAINZ_CLIENT_SECRET", "").strip(),
    )


def load_config(path: Path | None = None) -> Config:
    """Собирает конфигурацию из файла и окружения."""
    path = Path(path) if path else DEFAULT_CONFIG_PATH
    ensure_config_file(path)
    raw: dict[str, Any] = {}
    try:
        raw = tomllib.loads(path.read_text(encoding="utf-8"))
    except (OSError, tomllib.TOMLDecodeError) as exc:
        raise SystemExit(f"Ошибка чтения {path}: {exc}") from exc

    config = Config(config_path=path)
    for name, section in (
        ("paths", config.paths),
        ("matching", config.matching),
        ("covers", config.covers),
        ("behavior", config.behavior),
        ("network", config.network),
    ):
        if isinstance(raw.get(name), dict) and is_dataclass(section):
            _apply_section(section, raw[name])

    config.credentials = load_credentials()
    config.use_fingerprint = config.matching.use_fingerprint
    config.fingerprint_only = config.matching.fingerprint_only
    return config
