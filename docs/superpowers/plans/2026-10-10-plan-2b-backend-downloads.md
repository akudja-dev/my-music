# План 2b: загрузка (yt-dlp, ytmusicapi, очередь, прослушивание)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Бэкенд умеет показывать превью ссылки или результатов поиска, ставить загрузки в очередь, качать аудио с прогрессом, паузой, отменой и повтором, записывать теги и квадратную обложку и отдавать аудио для прослушивания.

**Architecture:** Пакет `mymusic/downloads`. `YtdlFactory` собирает параметры `YoutubeDL` из настроек и инструментов. `Prober` превращает ссылку в `ProbeResult` (yt-dlp или альбом YouTube Music через `YTMusicSource`) и ищет. `JobStore` хранит задания в SQLite. `DownloadManager` раздаёт треки пулу потоков, переводит хуки yt-dlp в события шины и после загрузки пишет теги через music-tidy. `PreviewService` проксирует аудиопоток. Маршруты в `api/downloads_api.py` и `api/files_api.py`.

**Tech Stack:** yt-dlp 2026.8.19 как библиотека, ytmusicapi 1.12, Pillow, music-tidy (`tags.write_file`, `naming.finalize_component`), FastAPI.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, раздел 3 и API раздела 6.

**Окружение:** команды из `E:\Claude_projects\my-music\backend`, тесты `.\.venv\Scripts\python.exe -m pytest -q`. План 2a выполнен: есть `AppContext`, `build_context`, `create_app`, `EventBus`, `SettingsStore`, `ToolsService`.

## Global Constraints

- Тесты не ходят в сеть: yt-dlp, ytmusicapi и HTTP подменяются.
- Длинное тире в регулярных выражениях пишется escape-последовательностью `\u2014`, литерал в исходниках запрещён.
- Скачанное кладётся только во входящие: одиночные треки в `<inbox>`, плейлисты и разбитые по главам ролики в `<inbox>\<папка задания>`, временные файлы в `<inbox>\.tmp`. Имя файла `<Исполнитель> - <Название> [<id>].<ext>`.
- Обложка: квадратная обложка альбома YouTube Music, если известна, иначе миниатюра ролика, обрезанная до квадрата, не больше 1200 px, JPEG.
- Файловые эндпоинты отдают только файлы внутри библиотеки и кэша превью и только аудио.
- Комментарии и сообщения по-русски, без длинных тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Приложение закрыли посреди загрузки: при следующем запуске трек снова в очереди и докачивается, а не висит в `downloading`.
2. Пользователь отменил загрузку: недокачанные `.part` удалены, готовые файлы других треков задания не тронуты.
3. В названии ролика есть `%` (например «100% Pure Love»): шаблон имени yt-dlp не ломается.
4. Путь в `/api/files/audio` указывает за пределы библиотеки или на не аудиофайл: 403, файл не отдаётся.
5. Сеть пропала на секунду: загрузка повторяется сама до двух раз, только потом ошибка с кнопкой «Повторить».

---

## Файловая структура

- `mymusic/downloads/__init__.py`: пакет.
- `mymusic/downloads/models.py`: `TagGuess`, `FormatInfo`, `Chapter`, `Entry`, `ProbeResult`, `SearchItem`, `SearchResult`, `CreateJobRequest`, `ErrorInfo`, `JobItem`, `Job`, `HistoryItem`.
- `mymusic/downloads/metadata.py`: `clean_title`, `clean_uploader`, `split_artist_title`, `guess_tags`.
- `mymusic/downloads/errors.py`: `UserError`, `ACTIONS`, `classify_error`.
- `mymusic/downloads/ytdl.py`: `YtdlLogger`, `YtdlFactory`, `parse_rate`, `file_stem`, `download_params`.
- `mymusic/downloads/ytmusic.py`: `YTMusicSource`, `AlbumInfo`, `AlbumTrack`, `large_thumbnail`.
- `mymusic/downloads/probe.py`: `Prober`, `ProbeError`.
- `mymusic/downloads/tagging.py`: `square_cover`, `find_thumbnail`, `fetch_cover`, `finalize_file`.
- `mymusic/downloads/store.py`: `JobStore`.
- `mymusic/downloads/manager.py`: `DownloadManager`, `job_state`, `unique_folder`.
- `mymusic/downloads/preview.py`: `PreviewService`, `StreamInfo`, `pick_stream`.
- `mymusic/api/downloads_api.py`, `mymusic/api/files_api.py`.
- Modify: `mymusic/context.py`, `mymusic/api/__init__.py`, `tests/conftest.py`, `tests/fakes.py`.

---

### Task 1: Модели, метаданные, ошибки

**Files:**
- Create: `backend/mymusic/downloads/__init__.py`, `backend/mymusic/downloads/models.py`, `backend/mymusic/downloads/metadata.py`, `backend/mymusic/downloads/errors.py`
- Test: `backend/tests/test_metadata.py`, `backend/tests/test_errors.py`

**Interfaces:**
- Produces: модели из списка выше; `TagGuess.merged(other) -> TagGuess` (непустые поля other поверх); `clean_title(str) -> str`; `clean_uploader(str) -> str | None`; `split_artist_title(title, uploader) -> (artist | None, title)`; `guess_tags(info: dict) -> TagGuess`; `UserError(code, message, action)` с `to_dict()`; `ACTIONS: dict[code, action]`; `classify_error(text) -> UserError`.

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/test_metadata.py`

```python
"""Чистка названий роликов и угадывание тегов."""

from __future__ import annotations

import pytest

from mymusic.downloads.metadata import clean_title, clean_uploader, guess_tags, split_artist_title
from mymusic.downloads.models import TagGuess


@pytest.mark.parametrize("raw, expected", [
    ("Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)",
     "Rick Astley - Never Gonna Give You Up"),
    ("Song [Official Music Video]", "Song"),
    ("Song (Official Audio)", "Song"),
    ("Song (Lyrics)", "Song"),
    ("Song [HD]", "Song"),
    ("Song (Visualizer)", "Song"),
    ("Song | Official Video", "Song"),
    ("Song #shorts #music", "Song"),
    ("Song (Live)", "Song (Live)"),
    ("Song (feat. Someone)", "Song (feat. Someone)"),
    ("Song (Remastered 2011)", "Song (Remastered 2011)"),
    ("  ", ""),
])
def test_clean_title(raw, expected):
    assert clean_title(raw) == expected


@pytest.mark.parametrize("raw, expected", [
    ("Pink Floyd - Topic", "Pink Floyd"),
    ("Rick Astley", "Rick Astley"),
    ("Daft Punk Official", "Daft Punk"),
    ("", None),
])
def test_clean_uploader(raw, expected):
    assert clean_uploader(raw) == expected


def test_split_with_dash():
    assert split_artist_title("AC/DC - Highway to Hell (Official Video)", "AC/DC") == ("AC/DC", "Highway to Hell")


def test_split_with_en_and_em_dash():
    assert split_artist_title("Artist \u2013 Title", None) == ("Artist", "Title")
    assert split_artist_title("Artist \u2014 Title", None) == ("Artist", "Title")


def test_split_without_separator_uses_uploader():
    assert split_artist_title("Wish You Were Here", "Pink Floyd - Topic") == ("Pink Floyd", "Wish You Were Here")


def test_number_in_title_is_not_a_track_number():
    assert split_artist_title("99 Luftballons", "Nena") == ("Nena", "99 Luftballons")


def test_guess_from_music_metadata():
    info = {
        "title": "Wish You Were Here", "track": "Wish You Were Here", "artists": ["Pink Floyd"],
        "album": "Wish You Were Here", "release_year": 1975, "uploader": "Pink Floyd - Topic",
        "track_number": 4,
    }
    assert guess_tags(info) == TagGuess(
        title="Wish You Were Here", artist="Pink Floyd", album="Wish You Were Here",
        year=1975, tracknumber=4,
    )


def test_guess_from_video_title():
    info = {"title": "Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)",
            "uploader": "Rick Astley"}
    tags = guess_tags(info)
    assert (tags.artist, tags.title, tags.album, tags.year) == ("Rick Astley", "Never Gonna Give You Up", None, None)


def test_guess_year_from_release_date():
    assert guess_tags({"title": "A - B", "release_date": "20110304"}).year == 2011


def test_merged_prefers_filled_values():
    base = TagGuess(title="A", artist="B")
    assert base.merged(TagGuess(title="C", album="")) == TagGuess(title="C", artist="B")
    assert base.merged(None) == base
```

**File:** `backend/tests/test_errors.py`

```python
"""Понятные сообщения для ошибок yt-dlp."""

from __future__ import annotations

import pytest

from mymusic.downloads.errors import ACTIONS, classify_error


@pytest.mark.parametrize("text, code, action", [
    ("ERROR: Unsupported URL: https://example.com", "unsupported_url", None),
    ("ERROR: [youtube] abc: Sign in to confirm you\u2019re not a bot. Use --cookies-from-browser", "sign_in", "enable_cookies"),
    ("ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate", "age_restricted", "enable_cookies"),
    ("ERROR: [youtube] abc: Private video. Sign in if you've been granted access", "unavailable", None),
    ("ERROR: [youtube] abc: Video unavailable", "unavailable", None),
    ("ERROR: The uploader has not made this video available in your country", "geo", "set_proxy"),
    ("WARNING: No supported JavaScript runtime could be found", "no_js_runtime", "open_tools"),
    ("ERROR: Postprocessing: ffprobe and ffmpeg not found. Please install", "no_ffmpeg", "open_tools"),
    ("ERROR: unable to download video data: HTTP Error 403: Forbidden", "ytdlp_outdated", "update_ytdlp"),
    ("ERROR: Requested format is not available", "ytdlp_outdated", "update_ytdlp"),
    ("ERROR: Unable to download webpage: <urlopen error timed out>", "network", "retry"),
    ("ERROR: [WinError 10054] An existing connection was forcibly closed", "network", "retry"),
    ("ERROR: unable to write data: [Errno 28] No space left on device", "disk_full", None),
    ("ERROR: unable to open for writing: [WinError 5] Access is denied", "permission", None),
])
def test_known_errors(text, code, action):
    error = classify_error(text)
    assert (error.code, error.action) == (code, action)
    assert error.message
    assert ACTIONS.get(code) == action


def test_unknown_error_keeps_text():
    error = classify_error("ERROR: [generic] something odd happened")
    assert error.code == "unknown"
    assert error.action == "retry"
    assert "something odd happened" in error.message
    assert not error.message.startswith("ERROR")
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_metadata.py tests/test_errors.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.downloads'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/downloads/__init__.py`

```python
"""Загрузка музыки: превью, поиск, очередь, прослушивание."""
```

**File:** `backend/mymusic/downloads/models.py`

```python
"""Модели загрузки: превью, поиск, задания, история."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, computed_field

from ..models import DownloadOptions


class TagGuess(BaseModel):
    """Теги, которые будут записаны в файл."""

    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    albumartist: Optional[str] = None
    year: Optional[int] = None
    tracknumber: Optional[int] = None
    tracktotal: Optional[int] = None
    discnumber: Optional[int] = None

    def merged(self, other: Optional["TagGuess"]) -> "TagGuess":
        """Новый набор: заполненные поля other поверх текущих."""
        if other is None:
            return self.model_copy()
        data = self.model_dump()
        for key, value in other.model_dump().items():
            if value not in (None, ""):
                data[key] = value
        return TagGuess(**data)


class FormatInfo(BaseModel):
    format_id: str
    ext: Optional[str] = None
    acodec: Optional[str] = None
    abr: Optional[float] = None
    asr: Optional[int] = None
    filesize: Optional[int] = None
    protocol: Optional[str] = None


class Chapter(BaseModel):
    title: str
    start: float
    end: float


class Entry(BaseModel):
    id: str
    url: str
    extractor: str
    title: str
    duration: Optional[float] = None
    thumbnail: Optional[str] = None
    cover_url: Optional[str] = None
    uploader: Optional[str] = None
    index: Optional[int] = None
    tags: TagGuess = Field(default_factory=TagGuess)
    already_downloaded: bool = False
    available: bool = True


class ProbeResult(BaseModel):
    probe_id: str
    kind: Literal["single", "playlist"]
    source_url: str
    extractor: str
    title: str
    uploader: Optional[str] = None
    thumbnail: Optional[str] = None
    cover_url: Optional[str] = None
    is_album: bool = False
    album: Optional[TagGuess] = None
    entries: list[Entry] = Field(default_factory=list)
    formats: list[FormatInfo] = Field(default_factory=list)
    chapters: list[Chapter] = Field(default_factory=list)
    duration_total: Optional[float] = None
    playlist_url: Optional[str] = None


SearchSource = Literal["ytmusic_songs", "ytmusic_albums", "youtube", "soundcloud"]


class SearchItem(BaseModel):
    kind: Literal["song", "album", "video", "playlist"]
    url: str
    title: str
    artist: Optional[str] = None
    album: Optional[str] = None
    year: Optional[int] = None
    duration: Optional[float] = None
    thumbnail: Optional[str] = None
    source: SearchSource


class SearchResult(BaseModel):
    query: str
    source: SearchSource
    items: list[SearchItem]


class CreateJobRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    probe_id: str
    entry_ids: list[str] = Field(min_length=1)
    mode: Literal["album", "tracks"] = "tracks"
    options: DownloadOptions = Field(default_factory=DownloadOptions)
    overrides: dict[str, TagGuess] = Field(default_factory=dict)
    album_override: Optional[TagGuess] = None


ItemState = Literal["queued", "downloading", "processing", "done", "failed", "canceled", "paused"]
JobState = Literal["queued", "running", "paused", "done", "partial", "failed", "canceled"]
OrganizeState = Literal["pending", "running", "done", "needs_decision", "in_inbox", "failed"]


class ErrorInfo(BaseModel):
    code: str
    message: str
    action: Optional[str] = None


class JobItem(BaseModel):
    id: str
    job_id: str
    idx: int
    url: str
    extractor: Optional[str] = None
    video_id: Optional[str] = None
    title: Optional[str] = None
    tags: TagGuess = Field(default_factory=TagGuess)
    cover_url: Optional[str] = None
    duration: Optional[float] = None
    state: ItemState
    stage: Optional[str] = None
    progress: float = 0.0
    downloaded_bytes: Optional[int] = None
    total_bytes: Optional[int] = None
    speed: Optional[float] = None
    eta: Optional[float] = None
    file_path: Optional[str] = None
    final_path: Optional[str] = None
    organize_note: Optional[str] = None
    error: Optional[ErrorInfo] = None
    updated_at: str


class Job(BaseModel):
    id: str
    created_at: str
    updated_at: str
    source_url: str
    title: str
    subtitle: Optional[str] = None
    thumbnail: Optional[str] = None
    kind: Literal["single", "playlist"]
    mode: Literal["album", "tracks"]
    options: DownloadOptions
    album: Optional[TagGuess] = None
    folder: str
    state: JobState
    organize_state: Optional[OrganizeState] = None
    organize_summary: Optional[dict[str, Any]] = None
    journal: Optional[str] = None
    items: list[JobItem] = Field(default_factory=list)

    @computed_field
    @property
    def progress(self) -> float:
        if not self.items:
            return 0.0
        return round(sum(item.progress for item in self.items) / len(self.items), 4)

    @computed_field
    @property
    def counts(self) -> dict[str, int]:
        result = {"total": len(self.items), "done": 0, "failed": 0, "active": 0, "queued": 0}
        for item in self.items:
            if item.state == "done":
                result["done"] += 1
            elif item.state == "failed":
                result["failed"] += 1
            elif item.state in ("downloading", "processing"):
                result["active"] += 1
            elif item.state == "queued":
                result["queued"] += 1
        return result


class HistoryItem(BaseModel):
    item_id: str
    job_id: str
    title: Optional[str] = None
    artist: Optional[str] = None
    album: Optional[str] = None
    source_url: str
    path: Optional[str] = None
    downloaded_at: str
    exists: bool = False
```

**File:** `backend/mymusic/downloads/metadata.py`

```python
"""Метаданные из yt-dlp: чистка названий роликов и угадывание тегов."""

from __future__ import annotations

import re
from typing import Any, Optional

from .models import TagGuess

# Скобки с мусором клипов: официальное видео, текст, качество, визуализатор.
_NOISE_WORDS = (
    r"official(?:\s+(?:music|lyric|hd|4k))?(?:\s+(?:video|audio|visuali[sz]er|clip))?",
    r"(?:music|lyric|lyrics)\s+video",
    r"lyrics?",
    r"visuali[sz]er",
    r"audio(?:\s+only)?",
    r"video(?:\s*clip)?",
    r"clip(?:\s+officiel)?",
    r"m/?v",
    r"(?:4k|hd)\s+remaster(?:ed)?",
    r"hd|hq|4k|8k|uhd|1080p|720p|60fps",
    r"explicit",
)
_BRACKET_NOISE = re.compile(
    r"\s*[\(\[\{]\s*(?:" + "|".join(_NOISE_WORDS) + r")\s*[\)\]\}]", re.IGNORECASE
)
_HASHTAGS = re.compile(r"(?:\s+#\w+)+\s*$")
# Дефис, короткое и длинное тире, тильда как разделитель «Исполнитель - Название».
_SEPARATOR = re.compile(r"\s+[-\u2013\u2014~]\s+")
_PIPE = re.compile(r"\s+[|\u2502\u2551]\s+")
_SPACES = re.compile(r"\s{2,}")
_TOPIC = re.compile(r"\s*-\s*topic$", re.IGNORECASE)
_OFFICIAL_SUFFIX = re.compile(r"\s+(?:official(?:\s+channel)?|music)$", re.IGNORECASE)
_YEAR = re.compile(r"(\d{4})")


def clean_title(title: Optional[str]) -> str:
    """Название ролика без мусора: (Official Video), [HQ], хэштеги, хвост после |."""
    text = _PIPE.split((title or "").strip())[0]
    previous = None
    # Мусор бывает подряд: (Official Video) (4K Remaster).
    while previous != text:
        previous = text
        text = _BRACKET_NOISE.sub("", text)
    text = _HASHTAGS.sub("", text)
    return _SPACES.sub(" ", text).strip(" -")


def clean_uploader(uploader: Optional[str]) -> Optional[str]:
    """Имя канала как имя исполнителя: без « - Topic» и «Official»."""
    name = (uploader or "").strip()
    if not name:
        return None
    name = _TOPIC.sub("", name)
    name = _OFFICIAL_SUFFIX.sub("", name)
    return name.strip() or None


def split_artist_title(title: Optional[str], uploader: Optional[str]) -> tuple[Optional[str], str]:
    """Исполнитель и название из «Исполнитель - Название», иначе исполнитель из канала."""
    cleaned = clean_title(title)
    parts = _SEPARATOR.split(cleaned, maxsplit=1)
    if len(parts) == 2 and parts[0].strip() and parts[1].strip():
        return parts[0].strip(), parts[1].strip()
    return clean_uploader(uploader), cleaned


def guess_tags(info: dict[str, Any]) -> TagGuess:
    """Теги по данным yt-dlp: музыкальные поля, если есть, иначе разбор заголовка."""
    track = str(info.get("track") or "").strip()
    artists = [str(name) for name in (info.get("artists") or []) if name]
    artist = str(info.get("artist") or "").strip() or ", ".join(artists) or str(info.get("creator") or "").strip()
    uploader = info.get("uploader") or info.get("channel")
    if track:
        title = track
        artist = artist or clean_uploader(uploader) or ""
    else:
        guessed, title = split_artist_title(info.get("title"), uploader)
        artist = artist or guessed or ""
    album_artists = [str(name) for name in (info.get("album_artists") or []) if name]
    albumartist = str(info.get("album_artist") or "").strip() or ", ".join(album_artists)
    year = _int(info.get("release_year")) or _year_of(info.get("release_date"))
    return TagGuess(
        title=title or None,
        artist=artist or None,
        album=str(info.get("album") or "").strip() or None,
        albumartist=albumartist or None,
        year=year,
        tracknumber=_int(info.get("track_number")),
        discnumber=_int(info.get("disc_number")),
    )


def _int(value: Any) -> Optional[int]:
    try:
        return int(value) if value not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _year_of(value: Any) -> Optional[int]:
    found = _YEAR.search(str(value or ""))
    return int(found.group(1)) if found else None
```

**File:** `backend/mymusic/downloads/errors.py`

```python
"""Перевод ошибок yt-dlp в понятные сообщения с действием."""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from typing import Optional


@dataclass(frozen=True)
class UserError:
    code: str
    message: str
    action: Optional[str] = None

    def to_dict(self) -> dict:
        return asdict(self)


_RULES: list[tuple[str, UserError]] = [
    (r"unsupported url", UserError("unsupported_url", "Ссылка не поддерживается")),
    (r"confirm you.?re not a bot|use --cookies",
     UserError("sign_in", "YouTube просит войти: включите cookies из браузера в настройках загрузки",
               "enable_cookies")),
    (r"confirm your age|age.?restricted|inappropriate for some users",
     UserError("age_restricted", "Ролик с возрастным ограничением: включите cookies браузера, где выполнен вход",
               "enable_cookies")),
    (r"private video|video unavailable|has been removed|no longer available|"
     r"this video is not available|account associated with this video has been terminated",
     UserError("unavailable", "Ролик недоступен: удалён или закрыт")),
    (r"in your country|geo.?restrict",
     UserError("geo", "Недоступно в вашем регионе: попробуйте прокси", "set_proxy")),
    (r"javascript runtime|js runtime|js_runtimes",
     UserError("no_js_runtime", "Для YouTube нужен JS-рантайм: Deno, Node или Bun", "open_tools")),
    (r"(?:ffmpeg|ffprobe)(?: and ffmpeg)?(?: is)? not (?:found|installed)",
     UserError("no_ffmpeg", "Не найден ffmpeg", "open_tools")),
    (r"http error 403|signature|nsig|requested format is not available|precondition check failed|"
     r"po.?token|unable to extract",
     UserError("ytdlp_outdated", "YouTube изменил защиту: обновите yt-dlp", "update_ytdlp")),
    (r"timed out|getaddrinfo|connection (?:reset|refused|aborted)|forcibly closed|temporary failure|"
     r"network is unreachable|winerror 100(?:54|60|65)|winerror 11001|remote end closed|ssl",
     UserError("network", "Проблема с сетью, попробуйте ещё раз", "retry")),
    (r"no space left|winerror 112|disk full",
     UserError("disk_full", "На диске не хватает места")),
    (r"permission denied|access is denied|winerror 5\b",
     UserError("permission", "Нет доступа к папке")),
]
_COMPILED = [(re.compile(pattern, re.IGNORECASE), error) for pattern, error in _RULES]
_PREFIX = re.compile(r"^(?:error|warning):\s*(?:\[[^\]]+\]\s*[\w-]*:\s*)?", re.IGNORECASE)

ACTIONS: dict[str, Optional[str]] = {error.code: error.action for _, error in _COMPILED}
ACTIONS.update({"unknown": "retry", "no_library": "open_settings", "no_file": "retry"})


def classify_error(text: str) -> UserError:
    for pattern, error in _COMPILED:
        if pattern.search(text or ""):
            return error
    return UserError("unknown", _short(text), "retry")


def _short(text: str) -> str:
    cleaned = _PREFIX.sub("", (text or "").strip())
    return (cleaned or "Неизвестная ошибка")[:300]
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/downloads backend/tests/test_metadata.py backend/tests/test_errors.py
git commit -m "Add download models, title cleanup and yt-dlp error mapping"
```

---

### Task 2: Параметры yt-dlp и YouTube Music

**Files:**
- Create: `backend/mymusic/downloads/ytdl.py`, `backend/mymusic/downloads/ytmusic.py`
- Modify: `backend/tests/fakes.py`
- Test: `backend/tests/test_ytdl.py`, `backend/tests/test_ytmusic.py`

**Interfaces:**
- Consumes: `SettingsStore`, `ToolsService` (`js_runtimes()`, `ffmpeg_location()`), `DownloadOptions`, `TagGuess`, `SearchItem`.
- Produces:
  - `YtdlFactory(settings, tools, ydl_class=None)`: `base_params() -> dict`, `create(extra=None)` (атрибут `ydl_class` можно подменить); `parse_rate(text) -> int | None`; `file_stem(tags, video_id, fallback="track") -> str`; `download_params(options, *, home, temp, stem, is_youtube, sponsorblock) -> dict`.
  - `YTMusicSource(factory=None)`: `search_songs(query, limit) -> list[SearchItem]`, `search_albums(query, limit)`, `album(browse_id) -> AlbumInfo | None`, `album_browse_id(playlist_id) -> str | None`; `AlbumInfo(browse_id, title, artist, year, cover_url, playlist_id, tracks)`, `AlbumTrack(video_id, title, artists, number, duration, available)`; `large_thumbnail(thumbnails, size)`.
  - В `tests/fakes.py`: `make_fake_ydl(responses) -> type`, `FakeYTMusicClient`.

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/fakes.py`

```python
"""Подделки внешних сервисов для тестов."""

from __future__ import annotations

import copy
import hashlib
import io
import shutil
import threading
import time
import zipfile
from pathlib import Path
from typing import Any, Callable, Optional


def make_wheel(package: str, version: str, extra: dict[str, str] | None = None) -> bytes:
    module = package.replace("-", "_")
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr(f"{module}/__init__.py", f"__version__ = '{version}'\n")
        archive.writestr(
            f"{module}-{version}.dist-info/METADATA",
            f"Metadata-Version: 2.1\nName: {package}\nVersion: {version}\n",
        )
        for name, text in (extra or {}).items():
            archive.writestr(name, text)
    return buffer.getvalue()


class FakePyPI:
    """Отвечает как JSON API PyPI по заранее заданным колёсам."""

    def __init__(self, releases: dict[str, dict[str, bytes]]) -> None:
        self.releases = releases
        self.corrupt = False

    def fetch_json(self, url: str) -> dict:
        name = url.split("/pypi/")[1].split("/")[0]
        files = {}
        for version, blob in self.releases[name].items():
            files[version] = [{
                "filename": f"{name.replace('-', '_')}-{version}-py3-none-any.whl",
                "url": f"https://files.example/{name}/{version}",
                "digests": {"sha256": hashlib.sha256(blob).hexdigest()},
                "yanked": False,
            }]
        return {"info": {"name": name}, "releases": files}

    def fetch_bytes(self, url: str) -> bytes:
        name, version = url.rsplit("/", 2)[-2:]
        blob = self.releases[name][version]
        return blob + b"tampered" if self.corrupt else blob


def make_fake_ydl(responses: dict[str, Any]) -> type:
    """Класс-подделка YoutubeDL с ответами по URL.

    Значение: словарь info (отдаётся копией), исключение (бросается) или
    функция (ydl, url, download) -> info для сложного поведения.
    """

    class FakeYDL:
        created: list[dict] = []

        def __init__(self, params: dict) -> None:
            self.params = params
            FakeYDL.created.append(params)

        def __enter__(self) -> "FakeYDL":
            return self

        def __exit__(self, *exc_info) -> bool:
            return False

        def extract_info(self, url: str, download: bool = False) -> dict:
            from yt_dlp.utils import DownloadError

            response = responses.get(url)
            if callable(response):
                return response(self, url, download)
            if isinstance(response, BaseException):
                raise response
            if response is None:
                raise DownloadError(f"ERROR: Unsupported URL: {url}")
            return copy.deepcopy(response)

    return FakeYDL


def fake_download(
    source_audio: Path,
    video_id: str,
    *,
    steps: int = 3,
    wait: Optional[threading.Event] = None,
    part_file: bool = False,
    thumbnail_size: Optional[tuple[int, int]] = (1280, 720),
    chapters: Optional[list[str]] = None,
    counter: Optional[dict] = None,
) -> Callable:
    """Поведение для make_fake_ydl: хуки прогресса, файл, миниатюра, главы."""

    def behaviour(ydl, url: str, download: bool) -> dict:
        from PIL import Image

        params = ydl.params
        home = Path(params["paths"]["home"])
        temp = Path(params["paths"]["temp"])
        stem = params["outtmpl"]["default"].replace(".%(ext)s", "").replace("%%", "%")
        suffix = source_audio.suffix.lstrip(".")
        hooks = params.get("progress_hooks") or []
        if counter is not None:
            with counter["lock"]:
                counter["active"] += 1
                counter["max"] = max(counter["max"], counter["active"])
        try:
            if part_file:
                (temp / f"{stem}.webm.part").write_bytes(b"partial")
            total = 1000
            for step in range(1, steps + 1):
                for hook in hooks:
                    hook({"status": "downloading", "downloaded_bytes": step * total // steps,
                          "total_bytes": total, "speed": 100.0, "eta": 1})
            if wait is not None:
                while not wait.is_set():
                    for hook in hooks:
                        hook({"status": "downloading", "downloaded_bytes": 500, "total_bytes": total})
                    time.sleep(0.01)
            for hook in hooks:
                hook({"status": "finished", "downloaded_bytes": total, "total_bytes": total})
        finally:
            if counter is not None:
                with counter["lock"]:
                    counter["active"] -= 1
        target = home / f"{stem}.{suffix}"
        shutil.copy(source_audio, target)
        if thumbnail_size:
            Image.new("RGB", thumbnail_size, (200, 30, 30)).save(home / f"{stem}.png")
        info: dict[str, Any] = {"id": video_id, "title": "x", "requested_downloads": [{"filepath": str(target)}]}
        if chapters:
            parts = []
            for number, title in enumerate(chapters, 1):
                path = home / f"{number:02d} - {title} [{video_id}].{suffix}"
                shutil.copy(source_audio, path)
                parts.append({"title": title, "start_time": 0, "end_time": 1, "filepath": str(path)})
            info["chapters"] = parts
        return info

    return behaviour


def probe_or_download(info: dict, download_behaviour: Callable) -> Callable:
    """Один URL: превью отдаёт info, загрузка идёт через download_behaviour."""

    def behaviour(ydl, url: str, download: bool) -> dict:
        if download:
            return download_behaviour(ydl, url, download)
        return copy.deepcopy(info)

    return behaviour


class FakeYTMusicClient:
    """Подделка ytmusicapi.YTMusic."""

    def __init__(self, songs=None, albums=None, album_details=None, browse_ids=None) -> None:
        self.songs = songs or []
        self.albums = albums or []
        self.album_details = album_details or {}
        self.browse_ids = browse_ids or {}

    def search(self, query, filter=None, limit=20):
        return list(self.songs if filter == "songs" else self.albums)[:limit]

    def get_album(self, browse_id):
        return copy.deepcopy(self.album_details[browse_id])

    def get_album_browse_id(self, playlist_id):
        return self.browse_ids.get(playlist_id)


def wait_until(predicate: Callable[[], bool], timeout: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.02)
    return predicate()
```

**File:** `backend/tests/test_ytdl.py`

```python
"""Параметры YoutubeDL."""

from __future__ import annotations

from pathlib import Path

import pytest

from mymusic.db import Database
from mymusic.downloads.models import TagGuess
from mymusic.downloads.ytdl import YtdlFactory, download_params, file_stem, parse_rate
from mymusic.models import DownloadOptions
from mymusic.settings import Settings, SettingsStore


class FakeTools:
    def __init__(self, runtimes=None, ffmpeg=None):
        self.runtimes = runtimes or {}
        self.ffmpeg = ffmpeg

    def js_runtimes(self):
        return self.runtimes

    def ffmpeg_location(self):
        return self.ffmpeg


@pytest.fixture()
def settings(tmp_path):
    db = Database(tmp_path / "app.db")
    yield SettingsStore(db, defaults_factory=Settings)
    db.close()


def test_base_params_defaults(settings):
    params = YtdlFactory(settings, FakeTools()).base_params()
    assert params["quiet"] is True
    assert params["noplaylist"] is True
    assert params["windowsfilenames"] is True
    assert "js_runtimes" not in params
    assert "cookiesfrombrowser" not in params


def test_base_params_from_settings_and_tools(settings):
    settings.update({"download": {"cookies_browser": "firefox", "proxy": "socks5://127.0.0.1:9050",
                                  "rate_limit": "2M"}})
    tools = FakeTools({"node": {"path": "C:/node.exe"}}, "C:/ffmpeg/bin")
    params = YtdlFactory(settings, tools).base_params()
    assert params["cookiesfrombrowser"] == ("firefox", None, None, None)
    assert params["proxy"] == "socks5://127.0.0.1:9050"
    assert params["ratelimit"] == 2 * 1024 * 1024
    assert params["js_runtimes"] == {"node": {"path": "C:/node.exe"}}
    assert params["ffmpeg_location"] == "C:/ffmpeg/bin"


def test_cookie_file_wins_over_browser(settings):
    settings.update({"download": {"cookies_browser": "firefox", "cookies_file": "C:/cookies.txt"}})
    params = YtdlFactory(settings, FakeTools()).base_params()
    assert params["cookiefile"] == "C:/cookies.txt"
    assert "cookiesfrombrowser" not in params


def test_create_uses_ydl_class(settings):
    class Recorder:
        def __init__(self, params):
            self.params = params

    factory = YtdlFactory(settings, FakeTools(), ydl_class=Recorder)
    ydl = factory.create({"skip_download": True})
    assert ydl.params["skip_download"] is True
    assert ydl.params["quiet"] is True


def test_parse_rate():
    assert parse_rate("500K") == 500 * 1024
    assert parse_rate("") is None
    assert parse_rate(None) is None


def test_file_stem():
    assert file_stem(TagGuess(artist="AC/DC", title="Thunderstruck"), "abc") == "AC-DC - Thunderstruck [abc]"
    assert file_stem(TagGuess(title="Solo"), "x1") == "Solo [x1]"
    assert file_stem(TagGuess(), None, "fallback") == "fallback"


def kwargs(**extra):
    base = {"home": Path("C:/inbox"), "temp": Path("C:/inbox/.tmp"), "stem": "A - B [id]",
            "is_youtube": True, "sponsorblock": True}
    base.update(extra)
    return base


def keys(params):
    return [pp["key"] for pp in params["postprocessors"]]


def test_original_keeps_codec_and_uses_sponsorblock():
    params = download_params(DownloadOptions(), **kwargs())
    assert params["format"] == "bestaudio/best"
    assert keys(params) == ["SponsorBlock", "FFmpegExtractAudio", "ModifyChapters"]
    extract = params["postprocessors"][1]
    assert extract["preferredcodec"] == "best"
    assert "preferredquality" not in extract
    assert params["postprocessors"][0]["categories"] == ["music_offtopic"]
    assert params["outtmpl"] == {"default": "A - B [id].%(ext)s"}
    assert params["paths"] == {"home": str(Path("C:/inbox")), "temp": str(Path("C:/inbox/.tmp"))}
    assert params["writethumbnail"] is True


def test_mp3_qualities():
    cbr = download_params(DownloadOptions(format="mp3"), **kwargs())["postprocessors"][1]
    vbr = download_params(DownloadOptions(format="mp3", mp3_quality="v0"), **kwargs())["postprocessors"][1]
    assert (cbr["preferredcodec"], cbr["preferredquality"]) == ("mp3", "320")
    assert vbr["preferredquality"] == "0"


def test_m4a_prefers_native_stream():
    params = download_params(DownloadOptions(format="m4a"), **kwargs())
    assert params["format"].startswith("bestaudio[ext=m4a]")


def test_sponsorblock_only_for_youtube():
    assert keys(download_params(DownloadOptions(), **kwargs(is_youtube=False))) == ["FFmpegExtractAudio"]
    assert keys(download_params(DownloadOptions(sponsorblock=False), **kwargs())) == ["FFmpegExtractAudio"]
    assert keys(download_params(DownloadOptions(), **kwargs(sponsorblock=False))) == ["FFmpegExtractAudio"]


def test_split_chapters():
    params = download_params(DownloadOptions(split_chapters=True), **kwargs(is_youtube=False))
    assert keys(params)[-1] == "FFmpegSplitChapters"
    assert "%(section_number)02d" in params["outtmpl"]["chapter"]


def test_percent_in_stem_is_escaped():
    params = download_params(DownloadOptions(), **kwargs(stem="100% Pure Love [id]"))
    assert params["outtmpl"]["default"] == "100%% Pure Love [id].%(ext)s"
```

**File:** `backend/tests/test_ytmusic.py`

```python
"""YouTube Music через ytmusicapi."""

from __future__ import annotations

from fakes import FakeYTMusicClient

from mymusic.downloads.ytmusic import YTMusicSource, large_thumbnail

THUMBS = [{"url": "https://lh3.googleusercontent.com/abc=w60-h60-l90-rj", "width": 60},
          {"url": "https://lh3.googleusercontent.com/abc=w120-h120-l90-rj", "width": 120}]

SONG = {"videoId": "vid1", "title": "Wish You Were Here", "artists": [{"name": "Pink Floyd", "id": "a"}],
        "album": {"name": "Wish You Were Here", "id": "b"}, "duration_seconds": 334, "thumbnails": THUMBS}
ALBUM = {"browseId": "MPREb_x", "title": "Animals", "year": "1977", "artists": [{"name": "Pink Floyd"}],
         "type": "Album", "thumbnails": THUMBS}
DETAIL = {
    "title": "Animals", "year": "1977", "artists": [{"name": "Pink Floyd"}], "thumbnails": THUMBS,
    "audioPlaylistId": "OLAK5uy_abc",
    "tracks": [
        {"videoId": "t1", "title": "Pigs on the Wing 1", "artists": [{"name": "Pink Floyd"}],
         "trackNumber": 1, "duration_seconds": 85, "isAvailable": True},
        {"videoId": None, "title": "Dogs", "artists": [{"name": "Pink Floyd"}],
         "trackNumber": 2, "duration_seconds": 1024, "isAvailable": False},
    ],
}


def source(**kwargs) -> YTMusicSource:
    client = FakeYTMusicClient(**kwargs)
    return YTMusicSource(lambda: client)


def test_large_thumbnail():
    assert large_thumbnail(THUMBS, 1200).endswith("=w1200-h1200-l90-rj")
    assert large_thumbnail([{"url": "https://i.ytimg.com/x.jpg"}], 1200) == "https://i.ytimg.com/x.jpg"
    assert large_thumbnail([], 100) is None


def test_search_songs():
    items = source(songs=[SONG, {"title": "no id"}]).search_songs("q", 10)
    assert len(items) == 1
    item = items[0]
    assert (item.kind, item.url, item.artist, item.album, item.duration) == (
        "song", "https://www.youtube.com/watch?v=vid1", "Pink Floyd", "Wish You Were Here", 334)
    assert item.source == "ytmusic_songs"


def test_search_albums():
    item = source(albums=[ALBUM]).search_albums("q", 10)[0]
    assert (item.kind, item.url, item.year, item.artist) == (
        "album", "https://music.youtube.com/browse/MPREb_x", 1977, "Pink Floyd")


def test_album_details():
    album = source(album_details={"MPREb_x": DETAIL}).album("MPREb_x")
    assert (album.title, album.artist, album.year, album.playlist_id) == ("Animals", "Pink Floyd", 1977, "OLAK5uy_abc")
    assert album.cover_url.endswith("=w1200-h1200-l90-rj")
    assert [t.available for t in album.tracks] == [True, False]
    assert album.tracks[0].number == 1


def test_album_browse_id():
    assert source(browse_ids={"OLAK5uy_abc": "MPREb_x"}).album_browse_id("OLAK5uy_abc") == "MPREb_x"
    assert source().album_browse_id("OLAK5uy_zzz") is None
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_ytdl.py tests/test_ytmusic.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.downloads.ytdl'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/downloads/ytdl.py`

```python
"""Параметры YoutubeDL: общие из настроек и инструментов, плюс загрузка аудио."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any, Optional

from musictidy.naming import finalize_component

from ..models import DownloadOptions
from ..settings import SettingsStore
from .models import TagGuess

log = logging.getLogger("mymusic.ytdlp")

FORMAT_SELECTORS = {
    "original": "bestaudio/best",
    "mp3": "bestaudio/best",
    "flac": "bestaudio/best",
    "m4a": "bestaudio[ext=m4a]/bestaudio/best",
    "opus": "bestaudio[acodec=opus]/bestaudio/best",
}
CODECS = {"original": "best", "mp3": "mp3", "m4a": "m4a", "opus": "opus", "flac": "flac"}
CHAPTER_TEMPLATE = "%(section_number)02d - %(section_title)s [%(id)s].%(ext)s"


class YtdlLogger:
    """Логгер для yt-dlp: всё в лог бэкенда, предупреждения запоминаются."""

    def __init__(self) -> None:
        self.warnings: list[str] = []

    def debug(self, message: str) -> None:
        log.debug(message)

    def info(self, message: str) -> None:
        log.info(message)

    def warning(self, message: str) -> None:
        self.warnings.append(message)
        log.warning(message)

    def error(self, message: str) -> None:
        log.error(message)


class YtdlFactory:
    """Собирает общие параметры YoutubeDL из настроек и найденных инструментов."""

    def __init__(self, settings: SettingsStore, tools: Any, ydl_class: Optional[type] = None) -> None:
        self.settings = settings
        self.tools = tools
        self.ydl_class = ydl_class

    def base_params(self) -> dict[str, Any]:
        download = self.settings.get().download
        params: dict[str, Any] = {
            "quiet": True,
            "no_warnings": False,
            "noprogress": True,
            "logger": YtdlLogger(),
            "noplaylist": True,
            "windowsfilenames": True,
            "trim_file_name": 150,
            "socket_timeout": 30,
            "retries": 5,
            "fragment_retries": 10,
            "extractor_retries": 2,
            "consoletitle": False,
        }
        runtimes = self.tools.js_runtimes()
        if runtimes:
            params["js_runtimes"] = runtimes
        ffmpeg = self.tools.ffmpeg_location()
        if ffmpeg:
            params["ffmpeg_location"] = ffmpeg
        if download.cookies_file:
            params["cookiefile"] = download.cookies_file
        elif download.cookies_browser:
            params["cookiesfrombrowser"] = (download.cookies_browser, None, None, None)
        if download.proxy:
            params["proxy"] = download.proxy
        limit = parse_rate(download.rate_limit)
        if limit:
            params["ratelimit"] = limit
        return params

    def create(self, extra: Optional[dict[str, Any]] = None):
        cls = self.ydl_class
        if cls is None:
            from yt_dlp import YoutubeDL

            cls = YoutubeDL
        return cls({**self.base_params(), **(extra or {})})


def parse_rate(text: Optional[str]) -> Optional[int]:
    """Скорость вида 2M или 500K в байтах в секунду."""
    if not text or not text.strip():
        return None
    from yt_dlp.utils import parse_bytes

    return parse_bytes(text.strip())


def file_stem(tags: TagGuess, video_id: Optional[str], fallback: str = "track") -> str:
    """Имя файла во входящих: «Исполнитель - Название [id]», безопасное для Windows."""
    title = (tags.title or "").strip() or fallback
    artist = (tags.artist or "").strip()
    stem = finalize_component(f"{artist} - {title}" if artist else title, max_len=110)
    return f"{stem} [{video_id}]" if video_id else stem


def download_params(
    options: DownloadOptions,
    *,
    home: Path,
    temp: Path,
    stem: str,
    is_youtube: bool,
    sponsorblock: bool,
) -> dict[str, Any]:
    """Параметры загрузки одного трека поверх base_params."""
    use_sponsorblock = sponsorblock and options.sponsorblock and is_youtube
    postprocessors: list[dict[str, Any]] = []
    if use_sponsorblock:
        postprocessors.append({"key": "SponsorBlock", "categories": ["music_offtopic"], "when": "after_filter"})
    extract: dict[str, Any] = {"key": "FFmpegExtractAudio", "preferredcodec": CODECS[options.format]}
    quality = _quality(options)
    if quality:
        extract["preferredquality"] = quality
    postprocessors.append(extract)
    if use_sponsorblock:
        # Как в CLI yt-dlp: ModifyChapters после извлечения аудио.
        postprocessors.append({"key": "ModifyChapters", "remove_sponsor_segments": ["music_offtopic"]})
    # Знак процента в названии иначе стал бы началом поля шаблона yt-dlp.
    outtmpl = {"default": f"{stem.replace('%', '%%')}.%(ext)s"}
    if options.split_chapters:
        postprocessors.append({"key": "FFmpegSplitChapters", "force_keyframes": False})
        outtmpl["chapter"] = CHAPTER_TEMPLATE
    return {
        "format": FORMAT_SELECTORS[options.format],
        "paths": {"home": str(home), "temp": str(temp)},
        "outtmpl": outtmpl,
        "writethumbnail": True,
        "postprocessors": postprocessors,
        "continuedl": True,
        "overwrites": False,
    }


def _quality(options: DownloadOptions) -> Optional[str]:
    if options.format == "mp3":
        return "0" if options.mp3_quality == "v0" else "320"
    if options.format == "m4a":
        return "256"
    if options.format == "opus":
        return "160"
    return None
```

**File:** `backend/mymusic/downloads/ytmusic.py`

```python
"""YouTube Music через ytmusicapi: поиск и альбомы без авторизации.

Плоская выдача yt-dlp по YouTube Music содержит только названия, поэтому
для поиска и альбомов используется ytmusicapi: там есть исполнители,
альбом, длительность, номера треков и квадратные обложки.
"""

from __future__ import annotations

import re
import threading
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from .models import SearchItem

_SIZE = re.compile(r"=w\d+-h\d+")


def large_thumbnail(thumbnails: Optional[list[dict[str, Any]]], size: int) -> Optional[str]:
    """URL самой большой миниатюры; у googleusercontent размер подменяется."""
    if not thumbnails:
        return None
    url = thumbnails[-1].get("url")
    if not url:
        return None
    return _SIZE.sub(f"=w{size}-h{size}", url) if _SIZE.search(url) else url


@dataclass
class AlbumTrack:
    video_id: Optional[str]
    title: str
    artists: list[str]
    number: Optional[int]
    duration: Optional[float]
    available: bool


@dataclass
class AlbumInfo:
    browse_id: str
    title: str
    artist: Optional[str]
    year: Optional[int]
    cover_url: Optional[str]
    playlist_id: Optional[str]
    tracks: list[AlbumTrack] = field(default_factory=list)


def _names(items: Optional[list[dict[str, Any]]]) -> list[str]:
    return [str(item["name"]) for item in items or [] if item.get("name")]


def _year(value: Any) -> Optional[int]:
    try:
        return int(str(value)[:4]) if value else None
    except ValueError:
        return None


class YTMusicSource:
    def __init__(self, factory: Optional[Callable[[], Any]] = None) -> None:
        self._factory = factory
        self._client: Any = None
        self._lock = threading.Lock()

    def _yt(self) -> Any:
        with self._lock:
            if self._client is None:
                if self._factory is not None:
                    self._client = self._factory()
                else:
                    from ytmusicapi import YTMusic

                    self._client = YTMusic()
            return self._client

    def search_songs(self, query: str, limit: int = 20) -> list[SearchItem]:
        items: list[SearchItem] = []
        for result in self._yt().search(query, filter="songs", limit=limit) or []:
            video_id = result.get("videoId")
            if not video_id:
                continue
            items.append(SearchItem(
                kind="song",
                url=f"https://www.youtube.com/watch?v={video_id}",
                title=result.get("title") or video_id,
                artist=", ".join(_names(result.get("artists"))) or None,
                album=(result.get("album") or {}).get("name"),
                year=_year(result.get("year")),
                duration=result.get("duration_seconds"),
                thumbnail=large_thumbnail(result.get("thumbnails"), 300),
                source="ytmusic_songs",
            ))
        return items

    def search_albums(self, query: str, limit: int = 20) -> list[SearchItem]:
        items: list[SearchItem] = []
        for result in self._yt().search(query, filter="albums", limit=limit) or []:
            browse_id = result.get("browseId")
            if not browse_id:
                continue
            items.append(SearchItem(
                kind="album",
                url=f"https://music.youtube.com/browse/{browse_id}",
                title=result.get("title") or browse_id,
                artist=", ".join(_names(result.get("artists"))) or None,
                year=_year(result.get("year")),
                thumbnail=large_thumbnail(result.get("thumbnails"), 300),
                source="ytmusic_albums",
            ))
        return items

    def album_browse_id(self, playlist_id: str) -> Optional[str]:
        try:
            return self._yt().get_album_browse_id(playlist_id) or None
        except Exception:  # noqa: BLE001
            return None

    def album(self, browse_id: str) -> Optional[AlbumInfo]:
        data = self._yt().get_album(browse_id)
        if not data:
            return None
        tracks = [
            AlbumTrack(
                video_id=track.get("videoId"),
                title=track.get("title") or "",
                artists=_names(track.get("artists")),
                number=track.get("trackNumber"),
                duration=track.get("duration_seconds"),
                available=bool(track.get("videoId")) and bool(track.get("isAvailable", True)),
            )
            for track in data.get("tracks") or []
        ]
        return AlbumInfo(
            browse_id=browse_id,
            title=data.get("title") or "",
            artist=", ".join(_names(data.get("artists"))) or None,
            year=_year(data.get("year")),
            cover_url=large_thumbnail(data.get("thumbnails"), 1200),
            playlist_id=data.get("audioPlaylistId"),
            tracks=tracks,
        )
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/downloads backend/tests
git commit -m "Add yt-dlp parameter builder and YouTube Music source"
```

---

### Task 3: Превью ссылок и поиск

**Files:**
- Create: `backend/mymusic/downloads/probe.py`
- Test: `backend/tests/test_probe.py`

**Interfaces:**
- Consumes: `YtdlFactory.create`, `YTMusicSource`, `guess_tags`, `classify_error`, модели Task 1.
- Produces: `ProbeError(error: UserError)`; `Prober(factory, ytmusic, archive_has, clock=time.monotonic)`: `probe(url) -> ProbeResult`, `get(probe_id) -> ProbeResult | None`, `remember(result) -> ProbeResult`, `raw(probe_id, entry_id) -> dict | None`, `remember_raw(probe_id, entry_id, info)`, `search(query, source) -> SearchResult`, `check_access() -> dict`; `audio_formats(info) -> list[FormatInfo]`.

- [ ] **Step 1: Write the failing test**

**File:** `backend/tests/test_probe.py`

```python
"""Превью ссылок и поиск."""

from __future__ import annotations

import pytest
from fakes import FakeYTMusicClient, make_fake_ydl

from mymusic.downloads.probe import Prober, ProbeError
from mymusic.downloads.ytmusic import YTMusicSource

VIDEO_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
VIDEO = {
    "id": "dQw4w9WgXcQ", "extractor_key": "Youtube", "webpage_url": VIDEO_URL,
    "title": "Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)",
    "uploader": "Rick Astley", "duration": 213, "thumbnail": "https://i.ytimg.com/vi/x/maxres.webp",
    "formats": [
        {"format_id": "sb0", "ext": "mhtml", "vcodec": "none", "acodec": "none", "protocol": "mhtml"},
        {"format_id": "140", "ext": "m4a", "vcodec": "none", "acodec": "mp4a.40.2", "abr": 129.5,
         "protocol": "https", "filesize": 3449447, "url": "https://media/140"},
        {"format_id": "251", "ext": "webm", "vcodec": "none", "acodec": "opus", "abr": 128.9,
         "protocol": "https", "filesize": 3433755, "url": "https://media/251"},
        {"format_id": "18", "ext": "mp4", "vcodec": "avc1", "acodec": "mp4a.40.2", "protocol": "https"},
    ],
    "chapters": [{"title": "Intro", "start_time": 0, "end_time": 10},
                 {"title": None, "start_time": 10, "end_time": 213}],
}
PLAYLIST_URL = "https://www.youtube.com/playlist?list=PL123"
PLAYLIST = {
    "_type": "playlist", "id": "PL123", "title": "Mix", "uploader": "Someone", "extractor_key": "YoutubeTab",
    "entries": [
        {"_type": "url", "ie_key": "Youtube", "id": "a1", "url": "https://www.youtube.com/watch?v=a1",
         "title": "Band A - First", "duration": 100, "channel": "Band A",
         "thumbnails": [{"url": "https://i/a1-small"}, {"url": "https://i/a1-big"}]},
        {"_type": "url", "ie_key": "Youtube", "id": "a2", "url": "https://www.youtube.com/watch?v=a2",
         "title": "[Private video]", "duration": None},
        None,
    ],
}
ALBUM_DETAIL = {
    "title": "Animals", "year": "1977", "artists": [{"name": "Pink Floyd"}],
    "thumbnails": [{"url": "https://lh3.googleusercontent.com/c=w120-h120-l90-rj"}],
    "audioPlaylistId": "OLAK5uy_animals",
    "tracks": [
        {"videoId": "t1", "title": "Pigs on the Wing 1", "artists": [{"name": "Pink Floyd"}],
         "trackNumber": 1, "duration_seconds": 85, "isAvailable": True},
        {"videoId": "t2", "title": "Dogs", "artists": [{"name": "Pink Floyd"}],
         "trackNumber": 2, "duration_seconds": 1024, "isAvailable": True},
    ],
}


class Factory:
    def __init__(self, responses):
        self.ydl_class = make_fake_ydl(responses)

    def create(self, extra=None):
        return self.ydl_class({"skip_download": True, **(extra or {})})


def make_prober(responses=None, ytmusic=None, downloaded=(), clock=None):
    client = ytmusic or FakeYTMusicClient()
    kwargs = {"clock": clock} if clock else {}
    return Prober(Factory(responses or {}), YTMusicSource(lambda: client),
                  lambda extractor, video_id: (extractor, video_id) in downloaded, **kwargs)


def test_single_video():
    prober = make_prober({VIDEO_URL: VIDEO})
    result = prober.probe(VIDEO_URL)
    assert result.kind == "single"
    entry = result.entries[0]
    assert (entry.tags.artist, entry.tags.title) == ("Rick Astley", "Never Gonna Give You Up")
    assert [f.format_id for f in result.formats] == ["140", "251"]
    assert [c.title for c in result.chapters] == ["Intro", "Часть 2"]
    assert prober.get(result.probe_id) == result
    assert prober.raw(result.probe_id, "dQw4w9WgXcQ")["id"] == "dQw4w9WgXcQ"


def test_playlist_flat_entries():
    prober = make_prober({PLAYLIST_URL: PLAYLIST}, downloaded={("youtube", "a1")})
    result = prober.probe(PLAYLIST_URL)
    assert result.kind == "playlist"
    assert result.is_album is False
    assert [e.id for e in result.entries] == ["a1", "a2"]
    assert result.entries[0].index == 1
    assert result.entries[0].thumbnail == "https://i/a1-big"
    assert result.entries[0].tags.artist == "Band A"
    assert result.entries[0].already_downloaded is True
    assert result.entries[1].available is False


def test_youtube_music_album_browse_url():
    client = FakeYTMusicClient(album_details={"MPREb_animals": ALBUM_DETAIL})
    prober = make_prober({}, ytmusic=client)
    result = prober.probe("https://music.youtube.com/browse/MPREb_animals")
    assert result.kind == "playlist" and result.is_album is True
    assert result.album.album == "Animals" and result.album.albumartist == "Pink Floyd"
    assert result.cover_url.endswith("=w1200-h1200-l90-rj")
    second = result.entries[1]
    assert second.url == "https://www.youtube.com/watch?v=t2"
    assert (second.tags.tracknumber, second.tags.tracktotal, second.tags.year) == (2, 2, 1977)


def test_olak_playlist_is_resolved_to_album():
    client = FakeYTMusicClient(album_details={"MPREb_animals": ALBUM_DETAIL},
                               browse_ids={"OLAK5uy_animals": "MPREb_animals"})
    result = make_prober({}, ytmusic=client).probe(
        "https://music.youtube.com/playlist?list=OLAK5uy_animals")
    assert result.is_album is True
    assert result.title == "Animals"


def test_video_inside_playlist_is_single_with_hint():
    url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123"
    result = make_prober({url: VIDEO}).probe(url)
    assert result.kind == "single"
    assert result.playlist_url == "https://www.youtube.com/playlist?list=PL123"


def test_bad_url():
    with pytest.raises(ProbeError) as caught:
        make_prober().probe("not a link")
    assert caught.value.error.code == "bad_url"


def test_ytdlp_error_is_classified():
    from yt_dlp.utils import DownloadError

    url = "https://www.youtube.com/watch?v=blocked"
    prober = make_prober({url: DownloadError("ERROR: [youtube] blocked: Sign in to confirm you're not a bot")})
    with pytest.raises(ProbeError) as caught:
        prober.probe(url)
    assert caught.value.error.code == "sign_in"


def test_cache_expires():
    now = [0.0]
    prober = make_prober({VIDEO_URL: VIDEO}, clock=lambda: now[0])
    result = prober.probe(VIDEO_URL)
    now[0] = Prober.TTL + 1
    assert prober.get(result.probe_id) is None


def test_search_sources():
    song = {"videoId": "s1", "title": "Song", "artists": [{"name": "A"}], "duration_seconds": 100}
    album = {"browseId": "MPREb_1", "title": "Album", "artists": [{"name": "A"}], "year": "2001"}
    youtube = {"_type": "playlist", "entries": [
        {"id": "y1", "url": "https://www.youtube.com/watch?v=y1", "title": "Video", "channel": "Ch", "duration": 50}]}
    prober = make_prober({"ytsearch20:hello": youtube}, ytmusic=FakeYTMusicClient(songs=[song], albums=[album]))
    assert prober.search("hello", "ytmusic_songs").items[0].url == "https://www.youtube.com/watch?v=s1"
    assert prober.search("hello", "ytmusic_albums").items[0].kind == "album"
    video = prober.search("hello", "youtube").items[0]
    assert (video.kind, video.artist, video.duration) == ("video", "Ch", 50)
    with pytest.raises(ProbeError):
        prober.search("  ", "youtube")


def test_check_access_ok_and_failing():
    song = {"videoId": "dQw4w9WgXcQ", "title": "Song", "artists": [{"name": "A"}]}
    ok = make_prober({VIDEO_URL: VIDEO}, ytmusic=FakeYTMusicClient(songs=[song])).check_access()
    assert ok["ok"] is True and ok["url"] == VIDEO_URL
    from yt_dlp.utils import DownloadError

    failing = make_prober({VIDEO_URL: DownloadError("Sign in to confirm you're not a bot")},
                          ytmusic=FakeYTMusicClient(songs=[song])).check_access()
    assert failing["ok"] is False and failing["error"]["code"] == "sign_in"
```

- [ ] **Step 2: Run test to verify it fails**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_probe.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.downloads.probe'`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/downloads/probe.py`

```python
"""Превью ссылки и поиск: yt-dlp для любых сайтов, ytmusicapi для YouTube Music."""

from __future__ import annotations

import logging
import re
import threading
import time
import uuid
from typing import Any, Callable, Optional
from urllib.parse import parse_qs, urlparse

from .errors import UserError, classify_error
from .metadata import guess_tags
from .models import Chapter, Entry, FormatInfo, ProbeResult, SearchItem, SearchResult, TagGuess
from .ytmusic import AlbumInfo, YTMusicSource

log = logging.getLogger("mymusic.probe")

_ALBUM_BROWSE = re.compile(r"music\.youtube\.com/browse/(MPREb_[\w-]+)")
_HIDDEN_TITLES = {"[private video]", "[deleted video]"}
SEARCH_LIMIT = 20
ACCESS_QUERY = "Beethoven Symphony No. 5"


class ProbeError(Exception):
    def __init__(self, error: UserError) -> None:
        super().__init__(error.message)
        self.error = error


class Prober:
    TTL = 1800.0

    def __init__(
        self,
        factory: Any,
        ytmusic: YTMusicSource,
        archive_has: Callable[[str, str], bool],
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.factory = factory
        self.ytmusic = ytmusic
        self.archive_has = archive_has
        self.clock = clock
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, ProbeResult]] = {}
        self._raw: dict[tuple[str, str], dict[str, Any]] = {}

    # --- Кэш ---------------------------------------------------------------

    def remember(self, result: ProbeResult) -> ProbeResult:
        with self._lock:
            self._expire()
            self._cache[result.probe_id] = (self.clock(), result)
        return result

    def get(self, probe_id: str) -> Optional[ProbeResult]:
        with self._lock:
            self._expire()
            found = self._cache.get(probe_id)
            return found[1] if found else None

    def raw(self, probe_id: str, entry_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            return self._raw.get((probe_id, entry_id))

    def remember_raw(self, probe_id: str, entry_id: str, info: dict[str, Any]) -> None:
        with self._lock:
            self._raw[(probe_id, entry_id)] = info

    def _expire(self) -> None:
        cutoff = self.clock() - self.TTL
        stale = [probe_id for probe_id, (stamp, _) in self._cache.items() if stamp < cutoff]
        for probe_id in stale:
            del self._cache[probe_id]
        for key in [key for key in self._raw if key[0] in stale]:
            del self._raw[key]

    # --- Превью ------------------------------------------------------------

    def probe(self, url: str) -> ProbeResult:
        url = (url or "").strip()
        if not re.match(r"^https?://", url, re.IGNORECASE):
            raise ProbeError(UserError("bad_url", "Это не похоже на ссылку"))
        album = self._ytmusic_album(url)
        if album is not None:
            return self.remember(self._from_album(url, album))
        return self.remember(self._from_ytdlp(url))

    def _ytmusic_album(self, url: str) -> Optional[AlbumInfo]:
        found = _ALBUM_BROWSE.search(url)
        browse_id = found.group(1) if found else None
        if browse_id is None:
            query = parse_qs(urlparse(url).query)
            playlist = (query.get("list") or [""])[0]
            if playlist.startswith("OLAK5uy_") and "v" not in query:
                browse_id = self.ytmusic.album_browse_id(playlist)
        if not browse_id:
            return None
        try:
            return self.ytmusic.album(browse_id)
        except Exception as exc:  # noqa: BLE001
            log.warning("альбом YouTube Music %s не получен: %s", browse_id, exc)
            return None

    def _from_album(self, url: str, album: AlbumInfo) -> ProbeResult:
        total = len(album.tracks)
        entries = []
        for position, track in enumerate(album.tracks, 1):
            number = track.number or position
            entries.append(Entry(
                id=track.video_id or f"missing-{position}",
                url=f"https://www.youtube.com/watch?v={track.video_id}" if track.video_id else url,
                extractor="Youtube",
                title=track.title or f"Трек {position}",
                duration=track.duration,
                thumbnail=album.cover_url,
                cover_url=album.cover_url,
                uploader=album.artist,
                index=number,
                tags=TagGuess(
                    title=track.title or None,
                    artist=", ".join(track.artists) or album.artist,
                    album=album.title or None,
                    albumartist=album.artist,
                    year=album.year,
                    tracknumber=number,
                    tracktotal=total,
                ),
                available=track.available,
            ))
        for entry in entries:
            entry.already_downloaded = self.archive_has("youtube", entry.id)
        return ProbeResult(
            probe_id=uuid.uuid4().hex,
            kind="playlist",
            source_url=url,
            extractor="YoutubeMusicAlbum",
            title=album.title or "Альбом",
            uploader=album.artist,
            thumbnail=album.cover_url,
            cover_url=album.cover_url,
            is_album=True,
            album=TagGuess(album=album.title or None, albumartist=album.artist, year=album.year),
            entries=entries,
            duration_total=sum(entry.duration or 0 for entry in entries) or None,
        )

    def _from_ytdlp(self, url: str) -> ProbeResult:
        query = parse_qs(urlparse(url).query)
        playlist_url = None
        if "v" in query and "list" in query:
            playlist_url = f"https://www.youtube.com/playlist?list={query['list'][0]}"
        try:
            with self.factory.create({"skip_download": True, "extract_flat": "in_playlist"}) as ydl:
                info = ydl.extract_info(url, download=False)
        except Exception as exc:  # noqa: BLE001
            raise ProbeError(classify_error(str(exc))) from exc
        if not info:
            raise ProbeError(UserError("unavailable", "По ссылке ничего не найдено"))

        extractor = info.get("extractor_key") or info.get("ie_key") or "Generic"
        probe_id = uuid.uuid4().hex
        if info.get("_type") in ("playlist", "multi_video") or "entries" in info:
            raw_entries = [entry for entry in (info.get("entries") or []) if entry]
            entries = [_entry(entry, extractor, index) for index, entry in enumerate(raw_entries, 1)]
            album = _playlist_album(info, extractor)
            result = ProbeResult(
                probe_id=probe_id,
                kind="playlist",
                source_url=url,
                extractor=extractor,
                title=info.get("title") or "Плейлист",
                uploader=info.get("uploader") or info.get("channel"),
                thumbnail=_thumbnail(info),
                is_album=album is not None,
                album=album,
                entries=entries,
                duration_total=sum(entry.duration or 0 for entry in entries) or None,
            )
        else:
            entry = _entry(info, extractor, None)
            result = ProbeResult(
                probe_id=probe_id,
                kind="single",
                source_url=url,
                extractor=extractor,
                title=entry.title,
                uploader=entry.uploader,
                thumbnail=entry.thumbnail,
                entries=[entry],
                formats=audio_formats(info),
                chapters=_chapters(info),
                duration_total=entry.duration,
                playlist_url=playlist_url,
            )
            self.remember_raw(probe_id, entry.id, info)
        for entry in result.entries:
            entry.already_downloaded = self.archive_has(entry.extractor.lower(), entry.id)
        return result

    # --- Поиск -------------------------------------------------------------

    def search(self, query: str, source: str) -> SearchResult:
        query = (query or "").strip()
        if not query:
            raise ProbeError(UserError("bad_query", "Пустой запрос"))
        try:
            if source == "ytmusic_songs":
                items = self.ytmusic.search_songs(query, SEARCH_LIMIT)
            elif source == "ytmusic_albums":
                items = self.ytmusic.search_albums(query, SEARCH_LIMIT)
            else:
                prefix = "ytsearch" if source == "youtube" else "scsearch"
                with self.factory.create({"skip_download": True, "extract_flat": "in_playlist"}) as ydl:
                    info = ydl.extract_info(f"{prefix}{SEARCH_LIMIT}:{query}", download=False)
                items = [_search_item(entry, source) for entry in (info or {}).get("entries") or [] if entry]
        except ProbeError:
            raise
        except Exception as exc:  # noqa: BLE001
            raise ProbeError(classify_error(str(exc))) from exc
        return SearchResult(query=query, source=source, items=items)

    def check_access(self) -> dict[str, Any]:
        """Пробует получить аудиопотоки трека YouTube Music с текущими настройками."""
        try:
            songs = self.ytmusic.search_songs(ACCESS_QUERY, 3)
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": classify_error(str(exc)).to_dict(), "url": None}
        if not songs:
            error = UserError("network", "YouTube Music не ответил", "retry")
            return {"ok": False, "error": error.to_dict(), "url": None}
        url = songs[0].url
        try:
            with self.factory.create({"skip_download": True}) as ydl:
                info = ydl.extract_info(url, download=False)
        except Exception as exc:  # noqa: BLE001
            return {"ok": False, "error": classify_error(str(exc)).to_dict(), "url": url}
        if audio_formats(info or {}):
            return {"ok": True, "error": None, "url": url, "title": (info or {}).get("title")}
        error = UserError("ytdlp_outdated", "Нет аудиопотоков: обновите yt-dlp", "update_ytdlp")
        return {"ok": False, "error": error.to_dict(), "url": url}


def audio_formats(info: dict[str, Any]) -> list[FormatInfo]:
    """Только аудиопотоки, лучшие первыми. Раскадровки и видео отбрасываются."""
    formats = [
        FormatInfo(
            format_id=str(item.get("format_id")),
            ext=item.get("ext"),
            acodec=item.get("acodec"),
            abr=item.get("abr"),
            asr=item.get("asr"),
            filesize=item.get("filesize") or item.get("filesize_approx"),
            protocol=item.get("protocol"),
        )
        for item in info.get("formats") or []
        if item.get("vcodec") in ("none", None) and item.get("acodec") not in (None, "none")
    ]
    return sorted(formats, key=lambda item: item.abr or 0, reverse=True)


def _chapters(info: dict[str, Any]) -> list[Chapter]:
    return [
        Chapter(title=chapter.get("title") or f"Часть {index}",
                start=float(chapter.get("start_time") or 0), end=float(chapter.get("end_time") or 0))
        for index, chapter in enumerate(info.get("chapters") or [], 1)
    ]


def _thumbnail(info: dict[str, Any]) -> Optional[str]:
    for item in reversed(info.get("thumbnails") or []):
        if item.get("url"):
            return item["url"]
    return info.get("thumbnail")


def _entry(info: dict[str, Any], default_extractor: str, index: Optional[int]) -> Entry:
    video_id = str(info.get("id") or uuid.uuid4().hex)
    title = info.get("title") or video_id
    duration = info.get("duration")
    return Entry(
        id=video_id,
        url=info.get("webpage_url") or info.get("url") or "",
        extractor=info.get("extractor_key") or info.get("ie_key") or default_extractor,
        title=title,
        duration=float(duration) if duration else None,
        thumbnail=_thumbnail(info),
        uploader=info.get("uploader") or info.get("channel"),
        index=index,
        tags=guess_tags(info),
        available=title.lower() not in _HIDDEN_TITLES and info.get("availability") != "private",
    )


def _playlist_album(info: dict[str, Any], extractor: str) -> Optional[TagGuess]:
    album = info.get("album")
    if album or "album" in extractor.lower():
        return TagGuess(
            album=album or info.get("title"),
            albumartist=info.get("artist") or info.get("uploader") or info.get("channel"),
            year=info.get("release_year"),
        )
    return None


def _search_item(info: dict[str, Any], source: str) -> SearchItem:
    duration = info.get("duration")
    return SearchItem(
        kind="video" if source == "youtube" else "song",
        url=info.get("url") or info.get("webpage_url") or "",
        title=info.get("title") or str(info.get("id") or ""),
        artist=info.get("uploader") or info.get("channel"),
        duration=float(duration) if duration else None,
        thumbnail=_thumbnail(info),
        source=source,
    )
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/downloads/probe.py backend/tests/test_probe.py
git commit -m "Add link preview and search via yt-dlp and YouTube Music"
```

---

### Task 4: Хранилище заданий, теги и обложка, менеджер загрузок

**Files:**
- Create: `backend/mymusic/downloads/store.py`, `backend/mymusic/downloads/tagging.py`, `backend/mymusic/downloads/manager.py`
- Modify: `backend/tests/conftest.py` (фикстура `silence_files`)
- Test: `backend/tests/test_tagging.py`, `backend/tests/test_manager.py`

**Interfaces:**
- Consumes: `Database`, `EventBus`, `SettingsStore`, `AppPaths`, `YtdlFactory`, `download_params`, `file_stem`, `Prober.get`, модели, `classify_error`.
- Produces:
  - `JobStore(db)`: `insert(job, items)`, `insert_items(items)`, `update_job(id, **fields)`, `update_item(id, **fields)`, `job(id)`, `jobs(active_only=False, limit=200)`, `item(id)`, `job_items(job_id)`, `items_in(states)`, `queued_items(limit)`, `delete_job(id)`, `finished_job_ids()`, `archive_has(extractor, video_id)`, `archive_add(extractor, video_id, item_id, path)`, `history(query="", limit=100, offset=0)`, `item_by_file(path)`.
  - `square_cover(data, size=1200) -> bytes | None`, `find_thumbnail(folder, video_id)`, `fetch_cover(url, get=None)`, `to_tagset(tags, comment)`, `finalize_file(path, tags, cover, source_url)`.
  - `DownloadManager(store, bus, settings, factory, prober, paths, *, on_job_done=None, retry_delays=(5.0, 15.0), poll_interval=0.5, cover_get=None)`: `start()`, `stop()`, `wake()`, `create_job(request) -> Job`, `job(id)`, `jobs(active_only)`, `cancel_job(id)`, `pause_job(id)`, `resume_job(id)`, `retry_job(id)`, `remove_job(id)`, `clear_finished() -> int`; `job_state(states) -> str`; `unique_folder(inbox, name) -> str`. События: `job` (полный Job), `job_item` (поля трека), `job_removed` (`{"id"}`).

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/conftest.py`

```python
"""Общие фикстуры тестов бэкенда."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

from mymusic.paths import AppPaths

TOKEN = "test-token-0123456789"

FORMAT_ARGS = {
    "mp3": ["-c:a", "libmp3lame", "-q:a", "9"],
    "m4a": ["-c:a", "aac", "-b:a", "64k"],
    "opus": ["-c:a", "libopus", "-b:a", "32k"],
    "flac": ["-c:a", "flac"],
}


@pytest.fixture()
def token() -> str:
    return TOKEN


@pytest.fixture()
def paths(tmp_path) -> AppPaths:
    return AppPaths(tmp_path / "data").ensure()


@pytest.fixture(scope="session")
def silence_files(tmp_path_factory) -> dict[str, Path]:
    """Двухсекундная тишина в нескольких форматах."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        pytest.skip("ffmpeg не найден в PATH")
    folder = tmp_path_factory.mktemp("silence")
    created: dict[str, Path] = {}
    for extension, args in FORMAT_ARGS.items():
        target = folder / f"sample.{extension}"
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
                   "-i", "anullsrc=r=44100:cl=stereo", "-t", "2", *args, str(target)]
        if subprocess.run(command, capture_output=True).returncode == 0 and target.exists():
            created[extension] = target
    if "mp3" not in created:
        pytest.skip("ffmpeg не смог создать тестовые файлы")
    return created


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
```

**File:** `backend/tests/test_tagging.py`

```python
"""Теги и обложка скачанного файла."""

from __future__ import annotations

import io
import shutil

from PIL import Image

from musictidy.tags import read_file
from mymusic.downloads.models import TagGuess
from mymusic.downloads.tagging import fetch_cover, finalize_file, find_thumbnail, square_cover


def png(size, color=(10, 20, 30)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, format="PNG")
    return buffer.getvalue()


def test_square_cover_crops_center():
    data = square_cover(png((1280, 720)))
    with Image.open(io.BytesIO(data)) as image:
        assert image.size == (720, 720)
        assert image.format == "JPEG"


def test_square_cover_limits_size():
    with Image.open(io.BytesIO(square_cover(png((3000, 3000)), size=1200))) as image:
        assert image.size == (1200, 1200)


def test_square_cover_rejects_garbage():
    assert square_cover(b"not an image") is None


def test_find_thumbnail(tmp_path):
    (tmp_path / "A - B [vid1].mp3").write_bytes(b"x")
    (tmp_path / "A - B [vid1].webp").write_bytes(b"x")
    (tmp_path / "Other [vid2].jpg").write_bytes(b"x")
    assert find_thumbnail(tmp_path, "vid1").name == "A - B [vid1].webp"
    assert find_thumbnail(tmp_path, "vid3") is None


def test_fetch_cover():
    class Response:
        status_code = 200
        content = png((600, 600))

    assert fetch_cover("https://x", get=lambda url, **kwargs: Response()) is not None

    class Missing:
        status_code = 404
        content = b""

    assert fetch_cover("https://x", get=lambda url, **kwargs: Missing()) is None


def test_finalize_writes_tags_and_art(tmp_path, silence_files):
    target = tmp_path / "song.mp3"
    shutil.copy(silence_files["mp3"], target)
    tags = TagGuess(title="Song", artist="Band", album="LP", year=2001, tracknumber=3, tracktotal=9)
    finalize_file(target, tags, square_cover(png((800, 800))), "https://www.youtube.com/watch?v=x")
    written, _, _, art = read_file(target)
    assert (written.title, written.artist, written.album, written.tracknumber, written.tracktotal) == (
        "Song", "Band", "LP", 3, 9)
    assert written.year == 2001
    assert written.comment == "https://www.youtube.com/watch?v=x"
    assert art
```

**File:** `backend/tests/test_manager.py`

```python
"""Очередь загрузок."""

from __future__ import annotations

import threading

import pytest
from fakes import fake_download, make_fake_ydl, wait_until

from musictidy.tags import read_file
from mymusic.db import Database
from mymusic.downloads.manager import DownloadManager, job_state, unique_folder
from mymusic.downloads.models import CreateJobRequest, Entry, ProbeResult, TagGuess
from mymusic.downloads.store import JobStore
from mymusic.events import EventBus
from mymusic.models import DownloadOptions
from mymusic.settings import Settings, SettingsStore


class Factory:
    def __init__(self, settings):
        self.settings = settings
        self.ydl_class = make_fake_ydl({})

    def create(self, extra=None):
        return self.ydl_class(dict(extra or {}))


class FakeProber:
    def __init__(self):
        self.results = {}

    def get(self, probe_id):
        return self.results.get(probe_id)

    def remember(self, result):
        self.results[result.probe_id] = result
        return result


@pytest.fixture()
def env(tmp_path, paths):
    db = Database(tmp_path / "app.db")
    settings = SettingsStore(db, defaults_factory=Settings)
    library = tmp_path / "Music"
    library.mkdir()
    settings.update({"library": {"root": str(library)}})
    bus = EventBus()
    events = []
    bus.add_listener(events.append)
    store = JobStore(db)
    factory = Factory(settings)
    prober = FakeProber()
    done_jobs = []
    manager = DownloadManager(store, bus, settings, factory, prober, paths,
                              on_job_done=done_jobs.append, retry_delays=(0.01, 0.01), poll_interval=0.02)
    environment = {"db": db, "settings": settings, "store": store, "factory": factory, "prober": prober,
                   "manager": manager, "library": library, "inbox": library / "_inbox",
                   "events": events, "done_jobs": done_jobs}
    yield environment
    manager.stop()
    bus.close()
    db.close()


def entry(video_id, title="Song", artist="Band", index=None, **kwargs):
    return Entry(id=video_id, url=f"https://www.youtube.com/watch?v={video_id}", extractor="Youtube",
                 title=title, index=index, tags=TagGuess(title=title, artist=artist), **kwargs)


def single_probe(env, video_id="vid1"):
    return env["prober"].remember(ProbeResult(
        probe_id=f"p-{video_id}", kind="single", source_url=f"https://www.youtube.com/watch?v={video_id}",
        extractor="Youtube", title="Song", entries=[entry(video_id)]))


def album_probe(env):
    return env["prober"].remember(ProbeResult(
        probe_id="p-album", kind="playlist", source_url="https://music.youtube.com/browse/MPREb_x",
        extractor="YoutubeMusicAlbum", title="LP", uploader="Band", is_album=True,
        album=TagGuess(album="LP", albumartist="Band", year=1999),
        entries=[entry("a1", "First", index=1), entry("a2", "Second", index=2)]))


def respond(env, mapping):
    env["factory"].ydl_class = make_fake_ydl(mapping)


def start_job(env, probe, **kwargs):
    env["manager"].start()
    request = CreateJobRequest(probe_id=probe.probe_id, entry_ids=[e.id for e in probe.entries], **kwargs)
    return env["manager"].create_job(request)


def state_of(env, job_id):
    return env["store"].job(job_id).state


def test_job_state_rules():
    assert job_state(["queued", "queued"]) == "queued"
    assert job_state(["done", "queued"]) == "running"
    assert job_state(["downloading", "done"]) == "running"
    assert job_state(["paused", "done"]) == "paused"
    assert job_state(["done", "done"]) == "done"
    assert job_state(["done", "failed"]) == "partial"
    assert job_state(["failed", "canceled"]) == "failed"
    assert job_state(["canceled"]) == "canceled"


def test_unique_folder(tmp_path):
    assert unique_folder(tmp_path, "Album: Live") == "Album - Live"
    assert unique_folder(tmp_path, "Album: Live") == "Album - Live (2)"


def test_single_download(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    item = env["store"].job(job.id).items[0]
    target = env["inbox"] / "Band - Song [vid1].mp3"
    assert item.file_path == str(target) and target.exists()
    tags, _, _, art = read_file(target)
    assert (tags.title, tags.artist, tags.comment) == ("Song", "Band", probe.entries[0].url)
    assert art
    assert not list(env["inbox"].glob("*.png"))
    assert env["store"].archive_has("youtube", "vid1")
    assert env["done_jobs"] == [job.id]
    assert env["store"].job(job.id).organize_state == "pending"
    assert any(event["type"] == "job_item" for event in env["events"])


def test_album_mode(env, silence_files):
    probe = album_probe(env)
    respond(env, {e.url: fake_download(silence_files["mp3"], e.id) for e in probe.entries})
    job = start_job(env, probe, mode="album")
    assert job.folder == "LP"
    assert wait_until(lambda: state_of(env, job.id) == "done")
    files = sorted((env["inbox"] / "LP").glob("*.mp3"))
    assert len(files) == 2
    numbers = sorted(read_file(path)[0].tracknumber for path in files)
    assert numbers == [1, 2]
    first = read_file(env["inbox"] / "LP" / "Band - First [a1].mp3")[0]
    assert (first.album, first.albumartist, first.year, first.tracktotal) == ("LP", "Band", 1999, 2)


def test_user_override_wins(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe, overrides={"vid1": TagGuess(title="Fixed Title")})
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert (env["inbox"] / "Band - Fixed Title [vid1].mp3").exists()


def test_concurrency_limit(env, silence_files):
    env["settings"].update({"download": {"concurrency": 1}})
    probe = album_probe(env)
    counter = {"active": 0, "max": 0, "lock": threading.Lock()}
    respond(env, {e.url: fake_download(silence_files["mp3"], e.id, steps=20, counter=counter)
                  for e in probe.entries})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert counter["max"] == 1


def test_cancel_removes_partials(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release, part_file=True)})
    job = start_job(env, probe)
    assert wait_until(lambda: env["store"].job(job.id).items[0].state == "downloading")
    env["manager"].cancel_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "canceled")
    assert not list((env["inbox"] / ".tmp").glob("*.part"))
    assert env["done_jobs"] == []


def test_pause_and_resume(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release)})
    job = start_job(env, probe)
    assert wait_until(lambda: env["store"].job(job.id).items[0].state == "downloading")
    env["manager"].pause_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "paused")
    release.set()
    env["manager"].resume_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_network_error_is_retried(env, silence_files):
    from yt_dlp.utils import DownloadError

    probe = single_probe(env)
    attempts = {"n": 0}
    download = fake_download(silence_files["mp3"], "vid1")

    def flaky(ydl, url, is_download):
        attempts["n"] += 1
        if attempts["n"] < 3:
            raise DownloadError("ERROR: Unable to download webpage: <urlopen error timed out>")
        return download(ydl, url, is_download)

    respond(env, {probe.entries[0].url: flaky})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    assert attempts["n"] == 3


def test_failure_is_classified_and_retry_works(env, silence_files):
    from yt_dlp.utils import DownloadError

    probe = single_probe(env)
    url = probe.entries[0].url
    respond(env, {url: DownloadError("ERROR: [youtube] vid1: Sign in to confirm you're not a bot")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "failed")
    item = env["store"].job(job.id).items[0]
    assert (item.error.code, item.error.action) == ("sign_in", "enable_cookies")
    respond(env, {url: fake_download(silence_files["mp3"], "vid1")})
    env["manager"].retry_job(job.id)
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_recovery_requeues_interrupted(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    request = CreateJobRequest(probe_id=probe.probe_id, entry_ids=["vid1"])
    job = env["manager"].create_job(request)
    item_id = env["store"].job(job.id).items[0].id
    env["store"].update_item(item_id, state="downloading")
    env["manager"].start()
    assert wait_until(lambda: state_of(env, job.id) == "done")


def test_split_chapters_creates_children(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1",
                                                      chapters=["Intro", "Main"])})
    job = start_job(env, probe, options=DownloadOptions(split_chapters=True))
    assert job.folder == "Song"
    assert wait_until(lambda: state_of(env, job.id) == "done")
    items = env["store"].job(job.id).items
    children = [item for item in items if item.file_path]
    assert len(children) == 2
    assert not (env["inbox"] / "Song" / "Band - Song [vid1].mp3").exists()
    first = read_file(env["inbox"] / "Song" / "01 - Intro [vid1].mp3")[0]
    assert (first.title, first.tracknumber, first.tracktotal, first.album) == ("Intro", 1, 2, "Song")


def test_remove_and_clear(env, silence_files):
    probe = single_probe(env)
    release = threading.Event()
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1", wait=release)})
    job = start_job(env, probe)
    assert wait_until(lambda: env["store"].job(job.id).items[0].state == "downloading")
    with pytest.raises(ValueError):
        env["manager"].remove_job(job.id)
    release.set()
    assert wait_until(lambda: state_of(env, job.id) == "done")
    env["store"].update_job(job.id, organize_state="done")
    assert env["manager"].clear_finished() == 1
    assert env["store"].job(job.id) is None


def test_create_job_validation(env):
    with pytest.raises(LookupError):
        env["manager"].create_job(CreateJobRequest(probe_id="missing", entry_ids=["x"]))
    env["settings"].update({"library": {"root": None}})
    probe = single_probe(env)
    with pytest.raises(RuntimeError):
        env["manager"].create_job(CreateJobRequest(probe_id=probe.probe_id, entry_ids=["vid1"]))


def test_history(env, silence_files):
    probe = single_probe(env)
    respond(env, {probe.entries[0].url: fake_download(silence_files["mp3"], "vid1")})
    job = start_job(env, probe)
    assert wait_until(lambda: state_of(env, job.id) == "done")
    history = env["store"].history()
    assert len(history) == 1
    assert (history[0].title, history[0].artist, history[0].exists) == ("Song", "Band", True)
    assert env["store"].history(query="nothing-like-this") == []
    assert env["store"].item_by_file(history[0].path).id == history[0].item_id
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `.\.venv\Scripts\python.exe -m pytest tests/test_tagging.py tests/test_manager.py -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.downloads.tagging'` и `ImportError` для `build_context` с новыми параметрами не возникает, так как эти тесты его не используют).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/downloads/tagging.py`

```python
"""Теги и обложка скачанного файла."""

from __future__ import annotations

import io
import logging
from pathlib import Path
from typing import Any, Callable, Optional

import requests
from PIL import Image

from musictidy.models import TagSet
from musictidy.tags import write_file

from .models import TagGuess

log = logging.getLogger("mymusic.tagging")

THUMB_EXTS = (".jpg", ".jpeg", ".png", ".webp")
COVER_SIZE = 1200


def square_cover(data: bytes, size: int = COVER_SIZE) -> Optional[bytes]:
    """Квадрат из центра картинки, не больше size, в JPEG."""
    try:
        with Image.open(io.BytesIO(data)) as source:
            image = source.convert("RGB")
    except (OSError, ValueError):
        return None
    side = min(image.size)
    left = (image.width - side) // 2
    top = (image.height - side) // 2
    image = image.crop((left, top, left + side, top + side))
    if side > size:
        image = image.resize((size, size), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=90)
    return buffer.getvalue()


def find_thumbnail(folder: Path, video_id: str) -> Optional[Path]:
    """Миниатюра, которую yt-dlp положил рядом с файлом."""
    marker = f"[{video_id}]"
    for path in sorted(folder.iterdir()):
        if path.is_file() and marker in path.name and path.suffix.lower() in THUMB_EXTS:
            return path
    return None


def fetch_cover(url: str, get: Optional[Callable[..., Any]] = None) -> Optional[bytes]:
    try:
        response = (get or requests.get)(url, timeout=20, headers={"User-Agent": "MyMusic"})
    except requests.RequestException as exc:
        log.debug("обложка %s не скачалась: %s", url, exc)
        return None
    if response.status_code != 200:
        return None
    return square_cover(response.content)


def to_tagset(tags: TagGuess, comment: Optional[str]) -> TagSet:
    return TagSet(
        title=tags.title,
        artist=tags.artist,
        albumartist=tags.albumartist,
        album=tags.album,
        date=str(tags.year) if tags.year else None,
        tracknumber=tags.tracknumber,
        tracktotal=tags.tracktotal,
        discnumber=tags.discnumber,
        comment=comment,
    )


def finalize_file(path: Path, tags: TagGuess, cover: Optional[bytes], source_url: Optional[str]) -> None:
    """Пишет теги, ссылку на источник в комментарий и обложку."""
    write_file(path, to_tagset(tags, source_url), art=cover)
```

**File:** `backend/mymusic/downloads/store.py`

```python
"""Задания и история загрузок в SQLite."""

from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable, Optional

from ..db import Database
from ..models import DownloadOptions
from .errors import ACTIONS
from .models import ErrorInfo, HistoryItem, Job, JobItem, TagGuess

JOB_FIELDS = {
    "title", "subtitle", "thumbnail", "state", "error", "error_code", "organize_state",
    "organize_summary", "journal", "folder",
}
ITEM_FIELDS = {
    "state", "progress", "downloaded_bytes", "total_bytes", "speed", "eta", "file_path",
    "final_path", "organize_note", "error", "error_code", "title", "tags",
}
ITEM_COLUMNS = (
    "id", "job_id", "idx", "url", "extractor", "video_id", "title", "tags", "cover_url", "duration",
    "state", "progress", "file_path", "updated_at",
)


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _error(code: Optional[str], message: Optional[str]) -> Optional[ErrorInfo]:
    if not message:
        return None
    code = code or "unknown"
    return ErrorInfo(code=code, message=message, action=ACTIONS.get(code))


def _normcase(path: str) -> str:
    return os.path.normcase(os.path.abspath(path))


class JobStore:
    def __init__(self, db: Database) -> None:
        self.db = db

    # --- Запись ------------------------------------------------------------

    def insert(self, job: dict[str, Any], items: list[dict[str, Any]]) -> None:
        with self.db.transaction() as conn:
            conn.execute(
                "INSERT INTO jobs(id, created_at, updated_at, source_url, title, subtitle, thumbnail, "
                "kind, mode, options, album, folder, state) VALUES(:id, :created_at, :updated_at, "
                ":source_url, :title, :subtitle, :thumbnail, :kind, :mode, :options, :album, :folder, :state)",
                job,
            )
            for item in items:
                conn.execute(self._item_sql(), self._item_row(item))

    def insert_items(self, items: list[dict[str, Any]]) -> None:
        with self.db.transaction() as conn:
            for item in items:
                conn.execute(self._item_sql(), self._item_row(item))

    @staticmethod
    def _item_sql() -> str:
        columns = ", ".join(ITEM_COLUMNS)
        values = ", ".join(f":{name}" for name in ITEM_COLUMNS)
        return f"INSERT INTO job_items({columns}) VALUES({values})"

    @staticmethod
    def _item_row(item: dict[str, Any]) -> dict[str, Any]:
        row = {name: item.get(name) for name in ITEM_COLUMNS}
        row["progress"] = row["progress"] or 0.0
        row["updated_at"] = row["updated_at"] or _now()
        return row

    def update_job(self, job_id: str, **fields: Any) -> None:
        self._update("jobs", JOB_FIELDS, job_id, fields)

    def update_item(self, item_id: str, **fields: Any) -> None:
        self._update("job_items", ITEM_FIELDS, item_id, fields)

    def _update(self, table: str, allowed: set[str], row_id: str, fields: dict[str, Any]) -> None:
        unknown = set(fields) - allowed
        if unknown:
            raise ValueError(f"нельзя обновить поля {sorted(unknown)}")
        values = {key: (json.dumps(value, ensure_ascii=False) if isinstance(value, dict) else value)
                  for key, value in fields.items()}
        values["updated_at"] = _now()
        assignments = ", ".join(f"{key} = :{key}" for key in values)
        self.db.execute(f"UPDATE {table} SET {assignments} WHERE id = :row_id", {**values, "row_id": row_id})

    def delete_job(self, job_id: str) -> bool:
        return self.db.execute("DELETE FROM jobs WHERE id = ?", (job_id,)).rowcount > 0

    # --- Чтение ------------------------------------------------------------

    def item(self, item_id: str) -> Optional[JobItem]:
        row = self.db.query_one("SELECT * FROM job_items WHERE id = ?", (item_id,))
        return self._to_item(row) if row else None

    def job_items(self, job_id: str) -> list[JobItem]:
        rows = self.db.query("SELECT * FROM job_items WHERE job_id = ? ORDER BY idx", (job_id,))
        return [self._to_item(row) for row in rows]

    def job(self, job_id: str) -> Optional[Job]:
        row = self.db.query_one("SELECT * FROM jobs WHERE id = ?", (job_id,))
        return self._to_job(row) if row else None

    def jobs(self, active_only: bool = False, limit: int = 200) -> list[Job]:
        sql = "SELECT * FROM jobs"
        if active_only:
            sql += " WHERE state IN ('queued', 'running', 'paused')"
        sql += " ORDER BY created_at DESC LIMIT ?"
        return [self._to_job(row) for row in self.db.query(sql, (limit,))]

    def items_in(self, states: Iterable[str]) -> list[JobItem]:
        states = list(states)
        marks = ", ".join("?" for _ in states)
        rows = self.db.query(f"SELECT * FROM job_items WHERE state IN ({marks})", tuple(states))
        return [self._to_item(row) for row in rows]

    def queued_items(self, limit: int) -> list[JobItem]:
        rows = self.db.query(
            "SELECT i.* FROM job_items i JOIN jobs j ON j.id = i.job_id "
            "WHERE i.state = 'queued' ORDER BY j.created_at, i.idx LIMIT ?",
            (limit,),
        )
        return [self._to_item(row) for row in rows]

    def finished_job_ids(self) -> list[str]:
        rows = self.db.query(
            "SELECT id FROM jobs WHERE state IN ('done', 'partial', 'failed', 'canceled') "
            "AND (organize_state IS NULL OR organize_state NOT IN ('pending', 'running'))"
        )
        return [row["id"] for row in rows]

    def item_by_file(self, path: str) -> Optional[JobItem]:
        target = _normcase(path)
        rows = self.db.query("SELECT * FROM job_items WHERE file_path IS NOT NULL OR final_path IS NOT NULL")
        for row in rows:
            for column in ("final_path", "file_path"):
                if row[column] and _normcase(row[column]) == target:
                    return self._to_item(row)
        return None

    # --- Архив и история ---------------------------------------------------

    def archive_has(self, extractor: str, video_id: str) -> bool:
        row = self.db.query_one(
            "SELECT 1 FROM archive WHERE extractor = ? AND video_id = ?", (extractor.lower(), video_id)
        )
        return row is not None

    def archive_add(self, extractor: str, video_id: str, item_id: str, path: Optional[str]) -> None:
        self.db.execute(
            "INSERT OR REPLACE INTO archive(extractor, video_id, item_id, path, downloaded_at) "
            "VALUES(?, ?, ?, ?, ?)",
            (extractor.lower(), video_id, item_id, path, _now()),
        )

    def history(self, query: str = "", limit: int = 100, offset: int = 0) -> list[HistoryItem]:
        rows = self.db.query(
            "SELECT * FROM job_items WHERE state = 'done' AND (file_path IS NOT NULL OR final_path IS NOT NULL) "
            "ORDER BY updated_at DESC, idx"
        )
        needle = query.strip().casefold()
        result: list[HistoryItem] = []
        for row in rows:
            item = self._to_item(row)
            haystack = " ".join(filter(None, [item.title, item.tags.artist, item.tags.album])).casefold()
            if needle and needle not in haystack:
                continue
            path = item.final_path or item.file_path
            result.append(HistoryItem(
                item_id=item.id, job_id=item.job_id, title=item.tags.title or item.title,
                artist=item.tags.artist, album=item.tags.album, source_url=item.url, path=path,
                downloaded_at=item.updated_at, exists=bool(path and Path(path).exists()),
            ))
        return result[offset: offset + limit]

    # --- Преобразование ----------------------------------------------------

    @staticmethod
    def _to_item(row) -> JobItem:
        return JobItem(
            id=row["id"], job_id=row["job_id"], idx=row["idx"], url=row["url"],
            extractor=row["extractor"], video_id=row["video_id"], title=row["title"],
            tags=TagGuess.model_validate_json(row["tags"]) if row["tags"] else TagGuess(),
            cover_url=row["cover_url"], duration=row["duration"], state=row["state"],
            progress=row["progress"] or 0.0, downloaded_bytes=row["downloaded_bytes"],
            total_bytes=row["total_bytes"], speed=row["speed"], eta=row["eta"],
            file_path=row["file_path"], final_path=row["final_path"], organize_note=row["organize_note"],
            error=_error(row["error_code"], row["error"]), updated_at=row["updated_at"],
        )

    def _to_job(self, row) -> Job:
        return Job(
            id=row["id"], created_at=row["created_at"], updated_at=row["updated_at"],
            source_url=row["source_url"], title=row["title"], subtitle=row["subtitle"],
            thumbnail=row["thumbnail"], kind=row["kind"], mode=row["mode"],
            options=DownloadOptions.model_validate_json(row["options"]),
            album=TagGuess.model_validate_json(row["album"]) if row["album"] else None,
            folder=row["folder"], state=row["state"], organize_state=row["organize_state"],
            organize_summary=json.loads(row["organize_summary"]) if row["organize_summary"] else None,
            journal=row["journal"], items=self.job_items(row["id"]),
        )
```

**File:** `backend/mymusic/downloads/manager.py`

```python
"""Очередь загрузок: задания из превью, параллельные потоки yt-dlp, прогресс."""

from __future__ import annotations

import logging
import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Optional

from musictidy.naming import finalize_component

from ..events import EventBus
from ..paths import AppPaths
from ..settings import SettingsStore
from .errors import UserError, classify_error
from .models import CreateJobRequest, Job, JobItem, TagGuess
from .store import JobStore
from .tagging import fetch_cover, finalize_file, find_thumbnail, square_cover
from .ytdl import download_params, file_stem

log = logging.getLogger("mymusic.downloads")

ACTIVE = ("downloading", "processing")
TERMINAL = ("done", "failed", "canceled")
AUDIO_EXTS = {".mp3", ".m4a", ".opus", ".ogg", ".flac", ".webm", ".wav", ".aac", ".mp4"}
STAGES = {
    "SponsorBlock": "Проверяю SponsorBlock",
    "FFmpegExtractAudio": "Извлекаю аудио",
    "ModifyChapters": "Вырезаю вставки",
    "FFmpegSplitChapters": "Разбиваю на части",
    "MoveFiles": "Переношу файл",
}
_CHAPTER_NAME = re.compile(r"^\d+\s*-\s*(.*?)\s*\[[^\]]+\]$")


class ItemFailed(Exception):
    def __init__(self, error: UserError) -> None:
        super().__init__(error.message)
        self.error = error


class _Control:
    def __init__(self) -> None:
        self.cancel = threading.Event()
        self.pause = False
        self.requeue = False


def _now() -> str:
    return datetime.now().isoformat(timespec="seconds")


def _cancelled() -> type:
    from yt_dlp.utils import DownloadCancelled

    return DownloadCancelled


def job_state(states: list[str]) -> str:
    """Состояние задания по состояниям его треков."""
    if not states:
        return "done"
    if any(state in ACTIVE for state in states):
        return "running"
    if any(state == "queued" for state in states):
        return "running" if any(state != "queued" for state in states) else "queued"
    if any(state == "paused" for state in states):
        return "paused"
    if all(state == "done" for state in states):
        return "done"
    if all(state == "canceled" for state in states):
        return "canceled"
    if any(state == "done" for state in states):
        return "partial"
    return "failed"


def unique_folder(inbox: Path, name: str) -> str:
    """Свободная папка во входящих, создаётся сразу, чтобы её не занял сосед."""
    base = finalize_component(name or "Загрузка", max_len=100)
    inbox.mkdir(parents=True, exist_ok=True)
    candidate, number = base, 2
    while True:
        try:
            (inbox / candidate).mkdir()
            return candidate
        except FileExistsError:
            candidate = f"{base} ({number})"
            number += 1


class DownloadManager:
    def __init__(
        self,
        store: JobStore,
        bus: EventBus,
        settings: SettingsStore,
        factory: Any,
        prober: Any,
        paths: AppPaths,
        *,
        on_job_done: Optional[Callable[[str], None]] = None,
        retry_delays: tuple[float, ...] = (5.0, 15.0),
        poll_interval: float = 0.5,
        cover_get: Optional[Callable[..., Any]] = None,
    ) -> None:
        self.store = store
        self.bus = bus
        self.settings = settings
        self.factory = factory
        self.prober = prober
        self.paths = paths
        self.on_job_done = on_job_done
        self.retry_delays = retry_delays
        self.poll_interval = poll_interval
        self.cover_get = cover_get
        self._lock = threading.RLock()
        self._controls: dict[str, _Control] = {}
        self._wake = threading.Event()
        self._stop = threading.Event()
        self._executor: Optional[ThreadPoolExecutor] = None
        self._dispatcher: Optional[threading.Thread] = None

    # --- Жизненный цикл ----------------------------------------------------

    def start(self) -> None:
        if self._dispatcher is not None:
            return
        # Трек, прерванный закрытием приложения, докачивается заново.
        for item in self.store.items_in(ACTIVE):
            self.store.update_item(item.id, state="queued")
        self._stop.clear()
        self._executor = ThreadPoolExecutor(max_workers=8, thread_name_prefix="download")
        self._dispatcher = threading.Thread(target=self._dispatch_loop, name="download-dispatcher", daemon=True)
        self._dispatcher.start()
        self._wake.set()

    def stop(self) -> None:
        self._stop.set()
        self._wake.set()
        with self._lock:
            for control in self._controls.values():
                control.requeue = True
                control.cancel.set()
        if self._dispatcher is not None:
            self._dispatcher.join(timeout=5)
            self._dispatcher = None
        if self._executor is not None:
            self._executor.shutdown(wait=True, cancel_futures=True)
            self._executor = None

    def wake(self) -> None:
        self._wake.set()

    # --- Задания -----------------------------------------------------------

    def create_job(self, request: CreateJobRequest) -> Job:
        probe = self.prober.get(request.probe_id)
        if probe is None:
            raise LookupError("превью устарело, откройте ссылку заново")
        inbox = self.settings.get().library.inbox_path()
        if inbox is None:
            raise RuntimeError("сначала выберите папку библиотеки в настройках")
        by_id = {entry.id: entry for entry in probe.entries}
        chosen = [by_id[entry_id] for entry_id in request.entry_ids
                  if entry_id in by_id and by_id[entry_id].available]
        if not chosen:
            raise ValueError("не выбрано ни одного доступного трека")

        album_mode = request.mode == "album" and probe.kind == "playlist"
        album: Optional[TagGuess] = None
        if album_mode:
            base = probe.album or TagGuess(album=probe.title, albumartist=probe.uploader)
            album = base.merged(request.album_override)
        if probe.kind == "single" and not request.options.split_chapters:
            folder = ""
        else:
            first_tags = chosen[0].tags.merged(request.overrides.get(chosen[0].id))
            name = (album.album if album and album.album else None) or (
                first_tags.title if probe.kind == "single" else probe.title)
            folder = unique_folder(inbox, name or chosen[0].title)

        now = _now()
        job_id = uuid.uuid4().hex
        total = len(probe.entries)
        items: list[dict[str, Any]] = []
        for position, entry in enumerate(chosen, 1):
            tags = entry.tags
            if album:
                tags = tags.merged(TagGuess(
                    album=album.album, albumartist=album.albumartist, year=album.year,
                    tracknumber=entry.index or position, tracktotal=total,
                ))
            tags = tags.merged(request.overrides.get(entry.id))
            items.append({
                "id": uuid.uuid4().hex, "job_id": job_id, "idx": position, "url": entry.url,
                "extractor": entry.extractor, "video_id": entry.id, "title": tags.title or entry.title,
                "tags": tags.model_dump_json(),
                "cover_url": entry.cover_url or (probe.cover_url if album_mode else None),
                "duration": entry.duration, "state": "queued", "progress": 0.0, "updated_at": now,
            })

        if probe.kind == "single":
            first = TagGuess.model_validate_json(items[0]["tags"])
            title, subtitle = first.title or chosen[0].title, first.artist
        else:
            title = album.album if album and album.album else probe.title
            subtitle = album.albumartist if album and album.albumartist else probe.uploader
        self.store.insert({
            "id": job_id, "created_at": now, "updated_at": now, "source_url": probe.source_url,
            "title": title, "subtitle": subtitle, "thumbnail": probe.cover_url or probe.thumbnail,
            "kind": probe.kind, "mode": request.mode, "options": request.options.model_dump_json(),
            "album": album.model_dump_json() if album else None, "folder": folder, "state": "queued",
        }, items)
        job = self.store.job(job_id)
        self.bus.publish("job", job.model_dump(mode="json"))
        self._wake.set()
        return job

    def job(self, job_id: str) -> Optional[Job]:
        return self.store.job(job_id)

    def jobs(self, active_only: bool = False) -> list[Job]:
        return self.store.jobs(active_only=active_only)

    def cancel_job(self, job_id: str) -> Job:
        job = self._require(job_id)
        for item in job.items:
            if item.state in ("queued", "paused"):
                self.store.update_item(item.id, state="canceled")
            elif item.state in ACTIVE:
                self._signal(item.id, pause=False)
        return self._refresh(job_id)

    def pause_job(self, job_id: str) -> Job:
        job = self._require(job_id)
        for item in job.items:
            if item.state == "queued":
                self.store.update_item(item.id, state="paused")
            elif item.state in ACTIVE:
                self._signal(item.id, pause=True)
        return self._refresh(job_id)

    def resume_job(self, job_id: str) -> Job:
        job = self._require(job_id)
        for item in job.items:
            if item.state == "paused":
                self.store.update_item(item.id, state="queued")
        self._wake.set()
        return self._refresh(job_id)

    def retry_job(self, job_id: str) -> Job:
        job = self._require(job_id)
        for item in job.items:
            if item.state in ("failed", "canceled"):
                self.store.update_item(item.id, state="queued", progress=0.0, error=None, error_code=None)
        self._wake.set()
        return self._refresh(job_id)

    def remove_job(self, job_id: str) -> None:
        job = self._require(job_id)
        if any(item.state in ACTIVE for item in job.items):
            raise ValueError("сначала остановите загрузку")
        self.store.delete_job(job_id)
        self.bus.publish("job_removed", {"id": job_id})

    def clear_finished(self) -> int:
        removed = 0
        for job_id in self.store.finished_job_ids():
            if self.store.delete_job(job_id):
                removed += 1
                self.bus.publish("job_removed", {"id": job_id})
        return removed

    def _require(self, job_id: str) -> Job:
        job = self.store.job(job_id)
        if job is None:
            raise KeyError(job_id)
        return job

    def _signal(self, item_id: str, pause: bool) -> None:
        with self._lock:
            control = self._controls.get(item_id)
            if control is not None:
                control.pause = pause
                control.cancel.set()

    # --- Диспетчер ---------------------------------------------------------

    def _dispatch_loop(self) -> None:
        while not self._stop.is_set():
            self._wake.wait(self.poll_interval)
            self._wake.clear()
            if self._stop.is_set():
                break
            try:
                self._fill_slots()
            except Exception:  # noqa: BLE001
                log.exception("диспетчер загрузок")

    def _fill_slots(self) -> None:
        limit = self.settings.get().download.concurrency
        started: set[str] = set()
        with self._lock:
            free = limit - len(self._controls)
            if free <= 0 or self._executor is None:
                return
            for item in self.store.queued_items(free):
                control = _Control()
                self._controls[item.id] = control
                self.store.update_item(item.id, state="downloading", progress=0.0, error=None, error_code=None)
                started.add(item.job_id)
                self._executor.submit(self._run_safe, item.id, control)
        for job_id in started:
            self._refresh(job_id)

    def _run_safe(self, item_id: str, control: _Control) -> None:
        try:
            self._run(item_id, control)
        except Exception as exc:  # noqa: BLE001
            log.exception("загрузка %s упала", item_id)
            self._finish(item_id, "failed", error=UserError("unknown", str(exc), "retry"))
        finally:
            with self._lock:
                self._controls.pop(item_id, None)
            item = self.store.item(item_id)
            if item is not None:
                self._refresh(item.job_id)
            self._wake.set()

    # --- Один трек ---------------------------------------------------------

    def _run(self, item_id: str, control: _Control) -> None:
        item = self.store.item(item_id)
        job = self.store.job(item.job_id) if item else None
        if item is None or job is None:
            return
        settings = self.settings.get()
        inbox = settings.library.inbox_path()
        if inbox is None:
            self._finish(item_id, "failed",
                         error=UserError("no_library", "Не выбрана папка библиотеки", "open_settings"))
            return
        home = inbox / job.folder if job.folder else inbox
        temp = inbox / ".tmp"
        home.mkdir(parents=True, exist_ok=True)
        temp.mkdir(parents=True, exist_ok=True)

        params = download_params(
            job.options, home=home, temp=temp,
            stem=file_stem(item.tags, item.video_id, item.title or "track"),
            is_youtube=(item.extractor or "").lower().startswith("youtube"),
            sponsorblock=settings.download.sponsorblock,
        )
        params["progress_hooks"] = [self._progress_hook(item, control)]
        params["postprocessor_hooks"] = [self._postprocessor_hook(item)]

        cancelled = _cancelled()
        try:
            info = self._download(item, params, control)
        except cancelled:
            if control.requeue:
                self._finish(item_id, "queued")
            elif control.pause:
                self._finish(item_id, "paused")
            else:
                self._remove_partials(item, [home, temp])
                self._finish(item_id, "canceled")
            return
        except ItemFailed as failure:
            self._finish(item_id, "failed", error=failure.error)
            return

        self._update(item, state="processing", stage="Записываю теги", progress=0.99)
        files = self._collect(info, home, item, job.options.split_chapters)
        if not files:
            self._finish(item_id, "failed", error=UserError("no_file", "yt-dlp не вернул файл", "retry"))
            return
        cover = self._cover(item, home)
        self.store.archive_add(item.extractor or "", item.video_id or item.id, item.id, str(files[0]))
        if job.options.split_chapters and len(files) > 1:
            self._split_children(item, files, cover)
            self._finish(item_id, "done", file_path=None, organize_note=f"разбито на {len(files)} частей")
            return
        finalize_file(files[0], item.tags, cover, item.url)
        self._finish(item_id, "done", file_path=str(files[0]))

    def _download(self, item: JobItem, params: dict[str, Any], control: _Control) -> dict[str, Any]:
        cancelled = _cancelled()
        attempt = 0
        while True:
            try:
                with self.factory.create(params) as ydl:
                    return ydl.extract_info(item.url, download=True)
            except cancelled:
                raise
            except Exception as exc:  # noqa: BLE001
                error = classify_error(str(exc))
                if error.code == "network" and attempt < len(self.retry_delays):
                    delay = self.retry_delays[attempt]
                    attempt += 1
                    self._update(item, stage=f"Повтор через {delay:.0f} с")
                    if control.cancel.wait(delay):
                        raise cancelled("остановлено во время ожидания повтора") from exc
                    continue
                log.warning("загрузка %s не удалась: %s", item.url, exc)
                raise ItemFailed(error) from exc

    def _progress_hook(self, item: JobItem, control: _Control) -> Callable[[dict[str, Any]], None]:
        cancelled = _cancelled()
        last_write = {"at": 0.0}

        def hook(status: dict[str, Any]) -> None:
            if control.cancel.is_set():
                raise cancelled("остановлено пользователем")
            kind = status.get("status")
            if kind == "downloading":
                done = status.get("downloaded_bytes") or 0
                total = status.get("total_bytes") or status.get("total_bytes_estimate")
                fields = {
                    "progress": min(0.98, done / total) if total else 0.0,
                    "downloaded_bytes": done, "total_bytes": total,
                    "speed": status.get("speed"), "eta": status.get("eta"),
                }
                self.bus.publish_throttled(
                    f"item:{item.id}", "job_item",
                    {"id": item.id, "job_id": item.job_id, "state": "downloading", **fields},
                )
                now = time.monotonic()
                if now - last_write["at"] >= 2.0:
                    last_write["at"] = now
                    self.store.update_item(item.id, **fields)
            elif kind == "finished":
                self._update(item, state="processing", stage="Обработка", progress=0.98)

        return hook

    def _postprocessor_hook(self, item: JobItem) -> Callable[[dict[str, Any]], None]:
        def hook(status: dict[str, Any]) -> None:
            if status.get("status") == "started":
                self._update(item, state="processing", stage=STAGES.get(status.get("postprocessor"), "Обработка"))

        return hook

    def _collect(self, info: dict[str, Any], home: Path, item: JobItem, split: bool) -> list[Path]:
        original = _final_path(info)
        if split:
            parts = [Path(chapter["filepath"]) for chapter in info.get("chapters") or []
                     if chapter.get("filepath") and Path(chapter["filepath"]).is_file()]
            if parts:
                if original and original.is_file() and original not in parts:
                    original.unlink(missing_ok=True)
                return parts
        if original and original.is_file():
            return [original]
        marker = f"[{item.video_id}]"
        return [path for path in sorted(home.iterdir())
                if path.is_file() and marker in path.name and path.suffix.lower() in AUDIO_EXTS][:1]

    def _cover(self, item: JobItem, home: Path) -> Optional[bytes]:
        cover = fetch_cover(item.cover_url, self.cover_get) if item.cover_url else None
        thumbnail = find_thumbnail(home, item.video_id) if item.video_id else None
        if cover is None and thumbnail is not None:
            cover = square_cover(thumbnail.read_bytes())
        if thumbnail is not None:
            thumbnail.unlink(missing_ok=True)
        return cover

    def _split_children(self, item: JobItem, files: list[Path], cover: Optional[bytes]) -> None:
        total = len(files)
        children = []
        for number, path in enumerate(files, 1):
            found = _CHAPTER_NAME.match(path.stem)
            title = (found.group(1) if found else path.stem).strip() or f"Часть {number}"
            tags = TagGuess(
                title=title, artist=item.tags.artist, album=item.tags.album or item.tags.title,
                albumartist=item.tags.albumartist or item.tags.artist, year=item.tags.year,
                tracknumber=number, tracktotal=total,
            )
            finalize_file(path, tags, cover, item.url)
            children.append({
                "id": uuid.uuid4().hex, "job_id": item.job_id, "idx": item.idx * 1000 + number,
                "url": item.url, "extractor": item.extractor, "video_id": f"{item.video_id}#{number}",
                "title": title, "tags": tags.model_dump_json(), "cover_url": None, "duration": None,
                "state": "done", "progress": 1.0, "file_path": str(path), "updated_at": _now(),
            })
        self.store.insert_items(children)

    def _remove_partials(self, item: JobItem, folders: list[Path]) -> None:
        marker = f"[{item.video_id}]"
        for folder in folders:
            if not folder.is_dir():
                continue
            for path in folder.iterdir():
                partial = path.suffix in (".part", ".ytdl", ".temp") or ".part-Frag" in path.name
                if marker in path.name and partial:
                    path.unlink(missing_ok=True)

    # --- Состояния ---------------------------------------------------------

    def _update(self, item: JobItem, stage: Optional[str] = None, **fields: Any) -> None:
        if fields:
            self.store.update_item(item.id, **fields)
        current = self.store.item(item.id)
        if current is None:
            return
        payload = current.model_dump(mode="json")
        payload["stage"] = stage
        self.bus.publish("job_item", payload, supersede=f"item:{item.id}")

    def _finish(self, item_id: str, state: str, error: Optional[UserError] = None, **fields: Any) -> None:
        item = self.store.item(item_id)
        if item is None:
            return
        values: dict[str, Any] = {"state": state, "speed": None, "eta": None,
                                  "error": error.message if error else None,
                                  "error_code": error.code if error else None}
        if state == "done":
            values["progress"] = 1.0
        values.update(fields)
        self._update(item, **values)

    def _refresh(self, job_id: str) -> Optional[Job]:
        notify = False
        with self._lock:
            job = self.store.job(job_id)
            if job is None:
                return None
            state = job_state([item.state for item in job.items])
            if state != job.state:
                self.store.update_job(job_id, state=state)
                finished = state in ("done", "partial")
                if finished and self.on_job_done and self.settings.get().organize.auto_organize:
                    self.store.update_job(job_id, organize_state="pending")
                    notify = True
            job = self.store.job(job_id)
        self.bus.publish("job", job.model_dump(mode="json"))
        if notify:
            try:
                self.on_job_done(job_id)
            except Exception:  # noqa: BLE001
                log.exception("обработчик завершения задания упал")
        return job


def _final_path(info: dict[str, Any]) -> Optional[Path]:
    for download in info.get("requested_downloads") or []:
        if download.get("filepath"):
            return Path(download["filepath"])
    return Path(info["filepath"]) if info.get("filepath") else None
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic/downloads backend/tests
git commit -m "Add job store, file tagging and the download manager"
```

---

### Task 5: Прослушивание, файлы, API загрузки, сборка контекста

**Files:**
- Create: `backend/mymusic/downloads/preview.py`, `backend/mymusic/api/downloads_api.py`, `backend/mymusic/api/files_api.py`
- Modify: `backend/mymusic/context.py`, `backend/mymusic/api/__init__.py`
- Test: `backend/tests/test_preview.py`, `backend/tests/test_api_downloads.py`

**Interfaces:**
- Consumes: всё из Tasks 1-4, `AppContext`, `get_ctx`.
- Produces:
  - `StreamInfo(url, headers, ext, protocol, mime)`; `pick_stream(info) -> StreamInfo | None`; `PreviewService(prober, factory, cache_dir, ffmpeg_location, session=None, runner=None)`: `stream_info(probe_id, entry_id)`, `snippet(stream, key, seconds=60) -> Path`, атрибут `session`.
  - Новые поля `AppContext`: `jobs, ytmusic, ytdl, prober, downloads, preview`; `build_context(..., ydl_class=None, ytmusic_factory=None, http_session=None, retry_delays=(5.0, 15.0), download_poll=0.5, cover_get=None)`.
  - Маршруты: `POST /api/probe`, `GET /api/probe/{probe_id}`, `POST /api/search`, `POST /api/youtube/check`, `GET /api/preview/{probe_id}/{entry_id}/audio`, `GET|POST /api/jobs`, `GET /api/jobs/{id}`, `POST /api/jobs/{id}/{cancel|pause|resume|retry}`, `DELETE /api/jobs/{id}`, `POST /api/jobs/clear-finished`, `GET /api/history`, `GET /api/files/audio`, `GET /api/covers/file`.
  - `allowed_roots(ctx) -> list[Path]`, `checked_path(ctx, raw, exts) -> Path` в `files_api`.

- [ ] **Step 1: Write the failing tests**

**File:** `backend/tests/conftest.py`

```python
"""Общие фикстуры тестов бэкенда."""

from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

import pytest

from mymusic.paths import AppPaths

TOKEN = "test-token-0123456789"

FORMAT_ARGS = {
    "mp3": ["-c:a", "libmp3lame", "-q:a", "9"],
    "m4a": ["-c:a", "aac", "-b:a", "64k"],
    "opus": ["-c:a", "libopus", "-b:a", "32k"],
    "flac": ["-c:a", "flac"],
}


@pytest.fixture()
def token() -> str:
    return TOKEN


@pytest.fixture()
def paths(tmp_path) -> AppPaths:
    return AppPaths(tmp_path / "data").ensure()


@pytest.fixture(scope="session")
def silence_files(tmp_path_factory) -> dict[str, Path]:
    """Двухсекундная тишина в нескольких форматах."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        pytest.skip("ffmpeg не найден в PATH")
    folder = tmp_path_factory.mktemp("silence")
    created: dict[str, Path] = {}
    for extension, args in FORMAT_ARGS.items():
        target = folder / f"sample.{extension}"
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi",
                   "-i", "anullsrc=r=44100:cl=stereo", "-t", "2", *args, str(target)]
        if subprocess.run(command, capture_output=True).returncode == 0 and target.exists():
            created[extension] = target
    if "mp3" not in created:
        pytest.skip("ffmpeg не смог создать тестовые файлы")
    return created


@pytest.fixture()
def ctx(paths):
    from fakes import FakeYTMusicClient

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
        ytmusic_factory=lambda: FakeYTMusicClient(),
        retry_delays=(0.01, 0.01),
        download_poll=0.02,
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
```

**File:** `backend/tests/test_preview.py`

```python
"""Прослушивание до загрузки."""

from __future__ import annotations

from pathlib import Path

import pytest

from mymusic.downloads.models import Entry, ProbeResult
from mymusic.downloads.preview import PreviewService, StreamInfo, pick_stream


def test_pick_prefers_http_audio_with_best_bitrate():
    info = {"formats": [
        {"format_id": "hls", "vcodec": "none", "acodec": "opus", "abr": 200, "protocol": "m3u8_native", "url": "u1"},
        {"format_id": "140", "vcodec": "none", "acodec": "mp4a", "abr": 129, "protocol": "https", "url": "u2", "ext": "m4a",
         "http_headers": {"User-Agent": "UA"}},
        {"format_id": "251", "vcodec": "none", "acodec": "opus", "abr": 130, "protocol": "https", "url": "u3", "ext": "webm"},
        {"format_id": "18", "vcodec": "avc1", "acodec": "mp4a", "protocol": "https", "url": "u4"},
    ]}
    stream = pick_stream(info)
    assert (stream.url, stream.ext, stream.mime) == ("u3", "webm", "audio/webm")


def test_pick_falls_back_to_direct_url():
    stream = pick_stream({"url": "https://cdn/x.mp3", "ext": "mp3", "protocol": "https"})
    assert stream.mime == "audio/mpeg"


def test_pick_nothing():
    assert pick_stream({"formats": []}) is None


class Prober:
    def __init__(self, result, raw=None):
        self.result = result
        self.raws = {}
        if raw:
            self.raws[(result.probe_id, result.entries[0].id)] = raw

    def get(self, probe_id):
        return self.result if probe_id == self.result.probe_id else None

    def raw(self, probe_id, entry_id):
        return self.raws.get((probe_id, entry_id))

    def remember_raw(self, probe_id, entry_id, info):
        self.raws[(probe_id, entry_id)] = info


class Factory:
    def __init__(self, info):
        self.info = info
        self.calls = 0

    def create(self, extra=None):
        factory = self

        class Ydl:
            def __enter__(self):
                return self

            def __exit__(self, *exc):
                return False

            def extract_info(self, url, download=False):
                factory.calls += 1
                return factory.info

        return Ydl()


def probe_result():
    return ProbeResult(probe_id="p1", kind="playlist", source_url="u", extractor="YoutubeTab", title="T",
                       entries=[Entry(id="e1", url="https://www.youtube.com/watch?v=e1", extractor="Youtube", title="x")])


def test_stream_info_extracts_flat_entry_once(tmp_path):
    info = {"formats": [{"format_id": "251", "vcodec": "none", "acodec": "opus", "abr": 130,
                         "protocol": "https", "url": "https://media/251", "ext": "webm"}]}
    factory = Factory(info)
    service = PreviewService(Prober(probe_result()), factory, tmp_path, lambda: None)
    assert service.stream_info("p1", "e1").url == "https://media/251"
    assert service.stream_info("p1", "e1").url == "https://media/251"
    assert factory.calls == 1


def test_stream_info_unknown_probe(tmp_path):
    service = PreviewService(Prober(probe_result()), Factory({}), tmp_path, lambda: None)
    with pytest.raises(LookupError):
        service.stream_info("nope", "e1")


def test_snippet_runs_ffmpeg_once(tmp_path):
    calls = []

    def runner(cmd, **kwargs):
        calls.append(cmd)
        Path(cmd[-1]).write_bytes(b"webm")

        class Result:
            returncode = 0

        return Result()

    service = PreviewService(Prober(probe_result()), Factory({}), tmp_path, lambda: "C:/ffmpeg/bin", runner=runner)
    stream = StreamInfo("https://media/hls.m3u8", {"User-Agent": "UA"}, "mp4", "m3u8_native", "audio/mp4")
    first = service.snippet(stream, "p1:e1")
    second = service.snippet(stream, "p1:e1")
    assert first == second and first.read_bytes() == b"webm"
    assert len(calls) == 1
    assert calls[0][0].endswith("ffmpeg.exe")
    assert "-headers" in calls[0]
```

**File:** `backend/tests/test_api_downloads.py`

```python
"""API загрузки: превью, поиск, задания, история, файлы, прослушивание."""

from __future__ import annotations

import copy

from fakes import FakeYTMusicClient, fake_download, make_fake_ydl, probe_or_download, wait_until

URL = "https://www.youtube.com/watch?v=vid00000001"
INFO = {
    "id": "vid00000001", "extractor_key": "Youtube", "webpage_url": URL,
    "title": "Band - Song (Official Video)", "uploader": "Band", "duration": 200,
    "formats": [{"format_id": "251", "vcodec": "none", "acodec": "opus", "abr": 130, "protocol": "https",
                 "url": "https://media/251", "ext": "webm"}],
}


def setup_library(client, tmp_path):
    root = tmp_path / "Music"
    root.mkdir()
    assert client.put("/api/settings", json={"library": {"root": str(root)}}).status_code == 200
    return root


def use_ydl(ctx, mapping):
    ctx.ytdl.ydl_class = make_fake_ydl(mapping)


def use_ytmusic(ctx, client):
    ctx.ytmusic._client = client


def test_probe_and_get(client, ctx):
    use_ydl(ctx, {URL: INFO})
    body = client.post("/api/probe", json={"url": URL}).json()
    assert body["kind"] == "single"
    assert body["entries"][0]["tags"]["artist"] == "Band"
    assert client.get(f"/api/probe/{body['probe_id']}").json()["probe_id"] == body["probe_id"]
    assert client.get("/api/probe/missing").status_code == 404


def test_probe_error_detail(client, ctx):
    use_ydl(ctx, {})
    response = client.post("/api/probe", json={"url": "https://example.com/x"})
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "unsupported_url"


def test_search(client, ctx):
    use_ytmusic(ctx, FakeYTMusicClient(songs=[{"videoId": "s1", "title": "Song", "artists": [{"name": "A"}]}]))
    body = client.post("/api/search", json={"query": "song", "source": "ytmusic_songs"}).json()
    assert body["items"][0]["url"] == "https://www.youtube.com/watch?v=s1"


def test_job_lifecycle_and_history(client, ctx, tmp_path, silence_files):
    root = setup_library(client, tmp_path)
    use_ydl(ctx, {URL: probe_or_download(INFO, fake_download(silence_files["mp3"], "vid00000001"))})
    probe = client.post("/api/probe", json={"url": URL}).json()
    response = client.post("/api/jobs", json={"probe_id": probe["probe_id"], "entry_ids": ["vid00000001"]})
    assert response.status_code == 201
    job_id = response.json()["id"]
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "done")
    assert [job["id"] for job in client.get("/api/jobs").json()] == [job_id]
    history = client.get("/api/history").json()
    assert history[0]["title"] == "Song" and history[0]["exists"] is True
    path = history[0]["path"]
    assert path.startswith(str(root))

    audio = client.get("/api/files/audio", params={"path": path})
    assert audio.status_code == 200
    assert audio.content == (root / "_inbox" / "Band - Song [vid00000001].mp3").read_bytes()
    cover = client.get("/api/covers/file", params={"path": path})
    assert cover.status_code == 200 and cover.headers["content-type"] == "image/jpeg"


def test_files_are_restricted(client, ctx, tmp_path):
    setup_library(client, tmp_path)
    outside = tmp_path / "secret.mp3"
    outside.write_bytes(b"x")
    assert client.get("/api/files/audio", params={"path": str(outside)}).status_code == 403
    text = tmp_path / "Music" / "notes.txt"
    text.write_text("x")
    assert client.get("/api/files/audio", params={"path": str(text)}).status_code == 403
    missing = tmp_path / "Music" / "nope.mp3"
    assert client.get("/api/files/audio", params={"path": str(missing)}).status_code == 404


def test_create_job_errors(client, ctx, tmp_path):
    use_ydl(ctx, {URL: INFO})
    probe = client.post("/api/probe", json={"url": URL}).json()
    request = {"probe_id": probe["probe_id"], "entry_ids": ["vid00000001"]}
    assert client.post("/api/jobs", json=request).status_code == 409
    setup_library(client, tmp_path)
    assert client.post("/api/jobs", json={**request, "probe_id": "gone"}).status_code == 404
    assert client.post("/api/jobs", json={**request, "entry_ids": ["nope"]}).status_code == 422


def test_job_actions_and_delete(client, ctx, tmp_path, silence_files):
    import threading

    setup_library(client, tmp_path)
    release = threading.Event()
    use_ydl(ctx, {URL: probe_or_download(INFO, fake_download(silence_files["mp3"], "vid00000001", wait=release))})
    probe = client.post("/api/probe", json={"url": URL}).json()
    job_id = client.post("/api/jobs", json={"probe_id": probe["probe_id"], "entry_ids": ["vid00000001"]}).json()["id"]
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "running")
    assert client.delete(f"/api/jobs/{job_id}").status_code == 409
    client.post(f"/api/jobs/{job_id}/pause")
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "paused")
    release.set()
    client.post(f"/api/jobs/{job_id}/cancel")
    assert wait_until(lambda: client.get(f"/api/jobs/{job_id}").json()["state"] == "canceled")
    assert client.post(f"/api/jobs/{job_id}/explode").status_code == 404
    assert client.post("/api/jobs/clear-finished").json() == {"removed": 1}
    assert client.get(f"/api/jobs/{job_id}").status_code == 404


def test_preview_proxy_passes_range(client, ctx):
    use_ydl(ctx, {URL: INFO})
    probe = client.post("/api/probe", json={"url": URL}).json()
    seen = {}

    class Upstream:
        status_code = 206
        headers = {"Content-Length": "3", "Content-Range": "bytes 0-2/100", "Content-Type": "video/webm"}

        def iter_content(self, size):
            yield b"abc"

        def close(self):
            seen["closed"] = True

    class Session:
        def get(self, url, headers=None, stream=False, timeout=None):
            seen["url"], seen["headers"] = url, headers
            return Upstream()

    ctx.preview.session = Session()
    response = client.get(f"/api/preview/{probe['probe_id']}/vid00000001/audio", headers={"Range": "bytes=0-2"})
    assert response.status_code == 206
    assert response.content == b"abc"
    assert response.headers["content-range"] == "bytes 0-2/100"
    assert response.headers["content-type"].startswith("audio/webm")
    assert seen["url"] == "https://media/251" and seen["headers"]["Range"] == "bytes=0-2"
    assert seen.get("closed") is True


def test_youtube_check(client, ctx):
    use_ytmusic(ctx, FakeYTMusicClient(songs=[{"videoId": "vid00000001", "title": "S", "artists": []}]))
    use_ydl(ctx, {URL: copy.deepcopy(INFO)})
    assert client.post("/api/youtube/check").json()["ok"] is True
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: FAIL (`ModuleNotFoundError: No module named 'mymusic.downloads.preview'`, `TypeError` про параметры `build_context`).

- [ ] **Step 3: Write minimal implementation**

**File:** `backend/mymusic/downloads/preview.py`

```python
"""Прослушивание до загрузки: прокси аудиопотока и короткий фрагмент через ffmpeg."""

from __future__ import annotations

import hashlib
import logging
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Optional

import requests

from ..tools.process import NO_WINDOW

log = logging.getLogger("mymusic.preview")

AUDIO_MIME = {
    "webm": "audio/webm", "weba": "audio/webm", "m4a": "audio/mp4", "mp4": "audio/mp4",
    "mp3": "audio/mpeg", "opus": "audio/ogg", "ogg": "audio/ogg", "flac": "audio/flac",
    "wav": "audio/wav", "aac": "audio/aac",
}
SNIPPET_KEEP = 30


@dataclass
class StreamInfo:
    url: str
    headers: dict[str, str] = field(default_factory=dict)
    ext: str = "webm"
    protocol: str = "https"
    mime: str = "audio/webm"


def pick_stream(info: dict[str, Any]) -> Optional[StreamInfo]:
    """Лучший аудиопоток, по возможности обычный HTTP, который можно проксировать."""
    formats = [
        item for item in info.get("formats") or []
        if item.get("vcodec") in ("none", None) and item.get("acodec") not in (None, "none") and item.get("url")
    ]
    http = [item for item in formats if str(item.get("protocol") or "").startswith("http")]
    pool = http or formats
    if not pool:
        if not info.get("url"):
            return None
        pool = [info]
    best = max(pool, key=lambda item: (item.get("abr") or 0, item.get("ext") == "webm"))
    ext = str(best.get("ext") or "webm")
    headers = dict(best.get("http_headers") or info.get("http_headers") or {})
    return StreamInfo(best["url"], headers, ext, str(best.get("protocol") or "https"), AUDIO_MIME.get(ext, "audio/webm"))


class PreviewService:
    def __init__(
        self,
        prober: Any,
        factory: Any,
        cache_dir: Path,
        ffmpeg_location: Callable[[], Optional[str]],
        session: Any = None,
        runner: Optional[Callable[..., Any]] = None,
    ) -> None:
        self.prober = prober
        self.factory = factory
        self.cache_dir = cache_dir
        self.ffmpeg_location = ffmpeg_location
        self.session = session or requests.Session()
        self.runner = runner or subprocess.run

    def stream_info(self, probe_id: str, entry_id: str) -> StreamInfo:
        raw = self.prober.raw(probe_id, entry_id)
        if raw is None or not (raw.get("formats") or raw.get("url")):
            probe = self.prober.get(probe_id)
            entry = next((item for item in probe.entries if item.id == entry_id), None) if probe else None
            if entry is None:
                raise LookupError("превью устарело, откройте ссылку заново")
            with self.factory.create({"skip_download": True}) as ydl:
                raw = ydl.extract_info(entry.url, download=False)
            self.prober.remember_raw(probe_id, entry_id, raw)
        stream = pick_stream(raw or {})
        if stream is None:
            raise LookupError("нет аудиопотока для прослушивания")
        return stream

    def snippet(self, stream: StreamInfo, key: str, seconds: int = 60) -> Path:
        """Первые seconds секунд потока в Opus: для HLS и прочего, что не проксируется."""
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        name = hashlib.sha1(key.encode("utf-8")).hexdigest()
        target = self.cache_dir / f"{name}.webm"
        if target.exists():
            return target
        folder = self.ffmpeg_location()
        ffmpeg = str(Path(folder) / "ffmpeg.exe") if folder else "ffmpeg"
        partial = self.cache_dir / f"{name}.part.webm"
        command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y"]
        if stream.headers:
            command += ["-headers", "".join(f"{k}: {v}\r\n" for k, v in stream.headers.items())]
        command += ["-i", stream.url, "-t", str(seconds), "-vn", "-c:a", "libopus", "-b:a", "96k", str(partial)]
        result = self.runner(command, capture_output=True, timeout=120, creationflags=NO_WINDOW)
        if getattr(result, "returncode", 1) != 0 or not partial.exists():
            partial.unlink(missing_ok=True)
            raise LookupError("не удалось подготовить фрагмент для прослушивания")
        partial.replace(target)
        self._prune()
        return target

    def _prune(self) -> None:
        files = sorted(self.cache_dir.glob("*.webm"), key=lambda path: path.stat().st_mtime, reverse=True)
        for path in files[SNIPPET_KEEP:]:
            path.unlink(missing_ok=True)
```

**File:** `backend/mymusic/api/downloads_api.py`

```python
"""Превью, поиск, прослушивание, задания и история загрузок."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from ..context import AppContext
from ..downloads.errors import classify_error
from ..downloads.models import CreateJobRequest, HistoryItem, Job, ProbeResult, SearchResult, SearchSource
from ..downloads.probe import ProbeError
from .deps import get_ctx

router = APIRouter(tags=["downloads"])

JOB_ACTIONS = ("cancel", "pause", "resume", "retry")


class ProbeRequest(BaseModel):
    url: str


class SearchRequest(BaseModel):
    query: str = Field(min_length=1)
    source: SearchSource = "ytmusic_songs"


@router.post("/probe", response_model=ProbeResult)
def probe(request: ProbeRequest, ctx: AppContext = Depends(get_ctx)) -> ProbeResult:
    try:
        return ctx.prober.probe(request.url)
    except ProbeError as exc:
        raise HTTPException(422, detail=exc.error.to_dict()) from exc


@router.get("/probe/{probe_id}", response_model=ProbeResult)
def get_probe(probe_id: str, ctx: AppContext = Depends(get_ctx)) -> ProbeResult:
    result = ctx.prober.get(probe_id)
    if result is None:
        raise HTTPException(404, detail="превью устарело")
    return result


@router.post("/search", response_model=SearchResult)
def search(request: SearchRequest, ctx: AppContext = Depends(get_ctx)) -> SearchResult:
    try:
        return ctx.prober.search(request.query, request.source)
    except ProbeError as exc:
        raise HTTPException(422, detail=exc.error.to_dict()) from exc


@router.post("/youtube/check")
def youtube_check(ctx: AppContext = Depends(get_ctx)) -> dict:
    return ctx.prober.check_access()


@router.get("/preview/{probe_id}/{entry_id}/audio")
def preview_audio(probe_id: str, entry_id: str, request: Request, ctx: AppContext = Depends(get_ctx)):
    try:
        stream = ctx.preview.stream_info(probe_id, entry_id)
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(502, detail=classify_error(str(exc)).to_dict()) from exc

    if stream.protocol.startswith("http"):
        headers = dict(stream.headers)
        if request.headers.get("range"):
            headers["Range"] = request.headers["range"]
        upstream = ctx.preview.session.get(stream.url, headers=headers, stream=True, timeout=(10, 30))
        if upstream.status_code not in (200, 206):
            upstream.close()
            raise HTTPException(502, detail={"code": "preview_failed",
                                             "message": f"источник ответил {upstream.status_code}",
                                             "action": "update_ytdlp"})
        passthrough = {name: upstream.headers[name] for name in ("Content-Length", "Content-Range")
                       if name in upstream.headers}
        passthrough["Accept-Ranges"] = "bytes"

        def body():
            try:
                yield from upstream.iter_content(65536)
            finally:
                upstream.close()

        return StreamingResponse(body(), status_code=upstream.status_code, media_type=stream.mime,
                                 headers=passthrough)
    try:
        path = ctx.preview.snippet(stream, f"{probe_id}:{entry_id}")
    except LookupError as exc:
        raise HTTPException(502, detail={"code": "preview_failed", "message": str(exc), "action": None}) from exc
    return FileResponse(path, media_type="audio/webm")


@router.get("/jobs", response_model=list[Job])
def list_jobs(active: bool = False, ctx: AppContext = Depends(get_ctx)) -> list[Job]:
    return ctx.downloads.jobs(active_only=active)


@router.post("/jobs", response_model=Job, status_code=201)
def create_job(request: CreateJobRequest, ctx: AppContext = Depends(get_ctx)) -> Job:
    try:
        return ctx.downloads.create_job(request)
    except LookupError as exc:
        raise HTTPException(404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, detail=str(exc)) from exc


@router.post("/jobs/clear-finished")
def clear_finished(ctx: AppContext = Depends(get_ctx)) -> dict:
    return {"removed": ctx.downloads.clear_finished()}


@router.get("/jobs/{job_id}", response_model=Job)
def get_job(job_id: str, ctx: AppContext = Depends(get_ctx)) -> Job:
    job = ctx.downloads.job(job_id)
    if job is None:
        raise HTTPException(404, detail="задание не найдено")
    return job


@router.post("/jobs/{job_id}/{action}", response_model=Job)
def job_action(job_id: str, action: str, ctx: AppContext = Depends(get_ctx)) -> Job:
    if action not in JOB_ACTIONS:
        raise HTTPException(404, detail="неизвестное действие")
    try:
        return getattr(ctx.downloads, f"{action}_job")(job_id)
    except KeyError as exc:
        raise HTTPException(404, detail="задание не найдено") from exc


@router.delete("/jobs/{job_id}", status_code=204)
def delete_job(job_id: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    try:
        ctx.downloads.remove_job(job_id)
    except KeyError as exc:
        raise HTTPException(404, detail="задание не найдено") from exc
    except ValueError as exc:
        raise HTTPException(409, detail=str(exc)) from exc
    return Response(status_code=204)


@router.get("/history", response_model=list[HistoryItem])
def history(q: str = "", limit: int = 100, offset: int = 0, ctx: AppContext = Depends(get_ctx)) -> list[HistoryItem]:
    return ctx.jobs.history(query=q, limit=max(1, min(limit, 500)), offset=max(0, offset))
```

**File:** `backend/mymusic/api/files_api.py`

```python
"""Локальные файлы библиотеки: аудио и встроенные обложки.

Отдаются только файлы внутри библиотеки (вместе с входящими) и кэша
превью, только аудио. Путь сначала приводится к абсолютному без ..,
затем сверяется с разрешёнными корнями.
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import FileResponse

from ..context import AppContext
from .deps import get_ctx

router = APIRouter(tags=["files"])

AUDIO_EXTS = {".mp3", ".m4a", ".mp4", ".opus", ".ogg", ".oga", ".flac", ".wav", ".aiff", ".aif", ".wma", ".webm"}
MIME = {".opus": "audio/ogg", ".oga": "audio/ogg", ".m4a": "audio/mp4", ".flac": "audio/flac",
        ".webm": "audio/webm", ".wma": "audio/x-ms-wma", ".aif": "audio/aiff", ".aiff": "audio/aiff"}


def allowed_roots(ctx: AppContext) -> list[Path]:
    roots = [ctx.paths.preview_cache]
    library = ctx.settings.get().library.root_path()
    if library is not None:
        roots.append(library)
    return roots


def _within(path: Path, root: Path) -> bool:
    child = os.path.normcase(os.path.abspath(str(path)))
    parent = os.path.normcase(os.path.abspath(str(root))).rstrip("\\/")
    return child == parent or child.startswith(parent + os.sep)


def checked_path(ctx: AppContext, raw: str, exts: set[str]) -> Path:
    path = Path(os.path.abspath(raw))
    if path.suffix.lower() not in exts:
        raise HTTPException(403, detail="тип файла не разрешён")
    if not any(_within(path, root) for root in allowed_roots(ctx)):
        raise HTTPException(403, detail="путь вне библиотеки")
    if not path.is_file():
        raise HTTPException(404, detail="файл не найден")
    return path


@router.get("/files/audio")
def file_audio(path: str, ctx: AppContext = Depends(get_ctx)) -> FileResponse:
    target = checked_path(ctx, path, AUDIO_EXTS)
    media = MIME.get(target.suffix.lower()) or mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    return FileResponse(target, media_type=media)


@router.get("/covers/file")
def file_cover(path: str, ctx: AppContext = Depends(get_ctx)) -> Response:
    target = checked_path(ctx, path, AUDIO_EXTS)
    from musictidy.tags import TagError, open_adapter

    try:
        art = open_adapter(target).read_art()
    except (TagError, OSError, ValueError):
        art = None
    if not art:
        raise HTTPException(404, detail="обложки нет")
    media = "image/png" if art[:8] == b"\x89PNG\r\n\x1a\n" else "image/jpeg"
    return Response(content=art, media_type=media, headers={"Cache-Control": "max-age=60"})
```

**File:** `backend/mymusic/api/__init__.py`

```python
"""Маршруты HTTP API."""

from __future__ import annotations

from fastapi import FastAPI

from . import downloads_api, files_api, settings_api, system, tools_api


def register(app: FastAPI) -> None:
    for module in (system, settings_api, tools_api, downloads_api, files_api):
        app.include_router(module.router, prefix="/api")
```

**File:** `backend/mymusic/context.py`

```python
"""Всё, что живёт один процесс: пути, база, настройки, ключи, шина, сервисы."""

from __future__ import annotations

import logging
import shutil
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from .db import Database
from .downloads.manager import DownloadManager
from .downloads.preview import PreviewService
from .downloads.probe import Prober
from .downloads.store import JobStore
from .downloads.ytdl import YtdlFactory
from .downloads.ytmusic import YTMusicSource
from .events import EventBus
from .keycheck import JsonGetter, requests_get_json
from .keystore import SECRET_NAMES, KeyringSecretStore, SecretStore
from .logs import MASKER
from .paths import AppPaths
from .presets import PresetStore
from .settings import Settings, SettingsStore, default_settings
from .tools.locate import VersionOf, Which
from .tools.process import run_text
from .tools.service import ToolsService
from .ytdlp_runtime import RuntimePackages

log = logging.getLogger("mymusic.context")

DEFAULT_ORIGINS = frozenset({
    "http://tauri.localhost",
    "https://tauri.localhost",
    "tauri://localhost",
    "http://localhost:1420",
    "http://127.0.0.1:1420",
})
# Код выхода «перезапустите меня»: оболочка не считает его падением.
EXIT_RESTART = 75


@dataclass
class AppContext:
    paths: AppPaths
    token: str
    origins: frozenset[str]
    db: Database
    settings: SettingsStore
    secrets: SecretStore
    presets: PresetStore
    bus: EventBus
    tools: ToolsService
    runtime: RuntimePackages
    jobs: Optional[JobStore] = None
    ytmusic: Optional[YTMusicSource] = None
    ytdl: Optional[YtdlFactory] = None
    prober: Optional[Prober] = None
    downloads: Optional[DownloadManager] = None
    preview: Optional[PreviewService] = None
    services: list[Any] = field(default_factory=list)
    http_json: JsonGetter = requests_get_json
    exit_handler: Optional[Callable[[int], None]] = None

    def start(self) -> None:
        for service in self.services:
            service.start()

    def stop(self) -> None:
        for service in reversed(self.services):
            try:
                service.stop()
            except Exception:  # noqa: BLE001
                log.exception("сервис %s не остановился", service)

    def request_exit(self, code: int) -> None:
        if self.exit_handler:
            self.exit_handler(code)


def build_context(
    paths: AppPaths,
    token: str,
    *,
    origins: frozenset[str] = DEFAULT_ORIGINS,
    secrets: Optional[SecretStore] = None,
    settings_defaults: Callable[[], Settings] = default_settings,
    which: Which = shutil.which,
    version_of: VersionOf = run_text,
    runtime: Optional[RuntimePackages] = None,
    ydl_class: Optional[type] = None,
    ytmusic_factory: Optional[Callable[[], Any]] = None,
    http_session: Any = None,
    retry_delays: tuple[float, ...] = (5.0, 15.0),
    download_poll: float = 0.5,
    cover_get: Optional[Callable[..., Any]] = None,
) -> AppContext:
    paths.ensure()
    db = Database(paths.db)
    bus = EventBus()
    settings = SettingsStore(
        db,
        on_change=lambda value: bus.publish("settings", value.model_dump()),
        defaults_factory=settings_defaults,
    )
    secret_store = secrets if secrets is not None else KeyringSecretStore()
    for name in SECRET_NAMES:
        MASKER.add(secret_store.get(name))
    tools = ToolsService(paths, settings, bus, which=which, version_of=version_of)
    jobs = JobStore(db)
    ytmusic = YTMusicSource(ytmusic_factory)
    ytdl = YtdlFactory(settings, tools, ydl_class)
    prober = Prober(ytdl, ytmusic, jobs.archive_has)
    downloads = DownloadManager(jobs, bus, settings, ytdl, prober, paths,
                                retry_delays=retry_delays, poll_interval=download_poll, cover_get=cover_get)
    preview = PreviewService(prober, ytdl, paths.preview_cache, tools.ffmpeg_location, session=http_session)
    context = AppContext(
        paths=paths,
        token=token,
        origins=origins,
        db=db,
        settings=settings,
        secrets=secret_store,
        presets=PresetStore(db),
        bus=bus,
        tools=tools,
        runtime=runtime or RuntimePackages(paths.packages),
        jobs=jobs,
        ytmusic=ytmusic,
        ytdl=ytdl,
        prober=prober,
        downloads=downloads,
        preview=preview,
    )
    context.services.append(downloads)
    return context
```

- [ ] **Step 4: Run tests**

Run: `.\.venv\Scripts\python.exe -m pytest -q`
Expected: все тесты проходят без предупреждений.

- [ ] **Step 5: Commit**

```bash
git add backend/mymusic backend/tests
git commit -m "Add preview streaming, file endpoints and download API"
```
