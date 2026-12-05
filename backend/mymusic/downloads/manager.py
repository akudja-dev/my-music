"""Очередь загрузок: задания из превью, параллельные потоки yt-dlp, прогресс."""

from __future__ import annotations

import logging
import re
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Callable, Optional

from musictidy.naming import finalize_component

from ..events import EventBus
from ..paths import AppPaths
from ..settings import SettingsStore
from ..util import now as _now
from .errors import UserError, classify_error
from .models import CreateJobRequest, Job, JobItem, TagGuess
from .sponsorblock import SponsorBlockGate
from .store import JobStore
from .tagging import fetch_cover, finalize_file, find_thumbnail, square_cover
from .ytdl import download_params, file_stem

log = logging.getLogger("mymusic.downloads")

ACTIVE = ("downloading", "processing")
TERMINAL = ("done", "failed", "canceled")
# Сколько ждём воркеры при остановке: ffmpeg может конвертировать длинный трек.
SHUTDOWN_WAIT = 5.0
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


def planned_tags(
    probe: Any,
    chosen: list[Any],
    mode: str,
    overrides: dict[str, TagGuess],
    album_override: Optional[TagGuess],
) -> tuple[Optional[TagGuess], list[TagGuess]]:
    """Теги выбранных треков: угаданные, поверх них альбом, поверх правки пользователя."""
    album: Optional[TagGuess] = None
    if mode == "album" and probe.kind == "playlist":
        album = (probe.album or TagGuess(album=probe.title, albumartist=probe.uploader)).merged(album_override)
    total = len(probe.entries)
    result: list[TagGuess] = []
    for position, entry in enumerate(chosen, 1):
        tags = entry.tags
        if album:
            tags = tags.merged(TagGuess(
                album=album.album, albumartist=album.albumartist, year=album.year,
                tracknumber=entry.index or position, tracktotal=total,
            ))
        result.append(tags.merged(overrides.get(entry.id)))
    return album, result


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
        sponsorblock: Optional[SponsorBlockGate] = None,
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
        self.sponsorblock = sponsorblock or SponsorBlockGate()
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
            executor, self._executor = self._executor, None
            # Без wait=True: постпроцессинг ffmpeg не зовёт хуки прогресса,
            # и закрытие окна иначе ждёт конца конвертации сколько угодно.
            executor.shutdown(wait=False, cancel_futures=True)
            deadline = time.monotonic() + SHUTDOWN_WAIT
            while time.monotonic() < deadline:
                with self._lock:
                    if not self._controls:
                        break
                time.sleep(0.05)
            else:
                log.warning("загрузки не остановились за %.0f с, оставляю их оболочке", SHUTDOWN_WAIT)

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

        album, tag_list = planned_tags(probe, chosen, request.mode, request.overrides, request.album_override)
        album_mode = album is not None
        if probe.kind == "single" and not request.options.split_chapters:
            folder = ""
        else:
            first_tags = chosen[0].tags.merged(request.overrides.get(chosen[0].id))
            name = (album.album if album and album.album else None) or (
                first_tags.title if probe.kind == "single" else probe.title)
            folder = unique_folder(inbox, name or chosen[0].title)

        now = _now()
        job_id = uuid.uuid4().hex
        items: list[dict[str, Any]] = []
        for position, (entry, tags) in enumerate(zip(chosen, tag_list), 1):
            items.append({
                "id": uuid.uuid4().hex, "job_id": job_id, "idx": position, "url": entry.url,
                "extractor": entry.extractor, "video_id": entry.id, "title": tags.title or entry.title,
                "tags": tags.model_dump_json(),
                "cover_url": entry.cover_url or (probe.cover_url if album_mode else None),
                "duration": entry.duration, "state": "queued", "progress": 0.0, "updated_at": now,
                "keep_duplicate": entry.id in request.keep_duplicates,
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
        """Задание очереди; убранное из списка для очереди не существует."""
        job = self.store.job(job_id)
        return None if job is None or job.hidden else job

    def jobs(self, active_only: bool = False) -> list[Job]:
        return self.store.jobs(active_only=active_only)

    def cancel_job(self, job_id: str) -> Job:
        # Под тем же локом, что и диспетчер: иначе трек успеет стать downloading
        # между чтением состояния и записью, и сигнал отмены до него не дойдёт.
        with self._lock:
            job = self._require(job_id)
            for item in job.items:
                if item.state in ("queued", "paused"):
                    self.store.update_item(item.id, state="canceled")
                elif item.state in ACTIVE:
                    self._signal(item.id, pause=False)
            return self._refresh(job_id)

    def pause_job(self, job_id: str) -> Job:
        with self._lock:
            job = self._require(job_id)
            for item in job.items:
                if item.state == "queued":
                    self.store.update_item(item.id, state="paused")
                elif item.state in ACTIVE:
                    self._signal(item.id, pause=True)
            return self._refresh(job_id)

    def resume_job(self, job_id: str) -> Job:
        with self._lock:
            job = self._require(job_id)
            for item in job.items:
                if item.state == "paused":
                    self.store.update_item(item.id, state="queued")
            self._wake.set()
            return self._refresh(job_id)

    def retry_job(self, job_id: str) -> Job:
        with self._lock:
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
        self.store.hide_job(job_id)
        self.bus.publish("job_removed", {"id": job_id})

    def clear_finished(self) -> int:
        removed = 0
        for job_id in self.store.finished_job_ids():
            if self.store.hide_job(job_id):
                removed += 1
                self.bus.publish("job_removed", {"id": job_id})
        return removed

    def _require(self, job_id: str) -> Job:
        job = self.job(job_id)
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

        is_youtube = (item.extractor or "").lower().startswith("youtube")
        wants_sponsorblock = settings.download.sponsorblock and job.options.sponsorblock and is_youtube
        if wants_sponsorblock and not self.sponsorblock.available():
            # Сервис не отвечает: качаем без вырезания вставок, а не падаем.
            wants_sponsorblock = False
            self._update(item, stage="SponsorBlock недоступен, вставки не вырезаются")
        params = download_params(
            job.options, home=home, temp=temp,
            stem=file_stem(item.tags, item.video_id, item.title or "track"),
            is_youtube=is_youtube,
            sponsorblock=wants_sponsorblock,
        )
        params["progress_hooks"] = [self._progress_hook(item, control)]
        params["postprocessor_hooks"] = [self._postprocessor_hook(item, control)]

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
                if error.code == "sponsorblock" and _drop_sponsorblock(params):
                    # Повтор сразу и без SponsorBlock: попыткой это не считается.
                    self.sponsorblock.mark_down()
                    self._update(item, stage="SponsorBlock недоступен, вставки не вырезаются")
                    continue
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
                    # Оценка размера у HLS дробная, а байты в модели целые.
                    "progress": min(0.98, done / total) if total else 0.0,
                    "downloaded_bytes": round(done), "total_bytes": round(total) if total else None,
                    "speed": status.get("speed"), "eta": status.get("eta"),
                }
                self.bus.publish_throttled(
                    f"item:{item.id}", "job_progress",
                    {"id": item.id, "job_id": item.job_id, "state": "downloading", **fields},
                )
                now = time.monotonic()
                if now - last_write["at"] >= 2.0:
                    last_write["at"] = now
                    self.store.update_item(item.id, **fields)
            elif kind == "finished":
                self._update(item, state="processing", stage="Обработка", progress=0.98)

        return hook

    def _postprocessor_hook(self, item: JobItem, control: _Control) -> Callable[[dict[str, Any]], None]:
        cancelled = _cancelled()

        def hook(status: dict[str, Any]) -> None:
            # Между постпроцессорами хук зовётся: отмена не ждёт конца конвертации.
            if control.cancel.is_set():
                raise cancelled("остановлено пользователем")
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
        proxy = self.settings.get().download.proxy
        cover = fetch_cover(item.cover_url, self.cover_get, proxy) if item.cover_url else None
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
                "keep_duplicate": item.keep_duplicate,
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


def _drop_sponsorblock(params: dict[str, Any]) -> bool:
    """Убирает SponsorBlock из постпроцессоров. True, если было что убирать."""
    before = params.get("postprocessors") or []
    after = [pp for pp in before if pp.get("key") not in ("SponsorBlock", "ModifyChapters")]
    params["postprocessors"] = after
    return len(after) != len(before)


def _final_path(info: dict[str, Any]) -> Optional[Path]:
    for download in info.get("requested_downloads") or []:
        if download.get("filepath"):
            return Path(download["filepath"])
    return Path(info["filepath"]) if info.get("filepath") else None
