"""Однопоточная очередь задач организации с приоритетами.

Запись на диск должна идти последовательно, чтобы журналы оставались
линейными, а MusicBrainz всё равно отвечает не чаще раза в секунду.
Меньшее число приоритета выполняется раньше.
"""

from __future__ import annotations

import itertools
import logging
import queue
import threading
from concurrent.futures import Future
from typing import Any, Callable, Optional

log = logging.getLogger("mymusic.organize.queue")

PRIORITY_USER = 0
PRIORITY_DOWNLOAD = 10
PRIORITY_APPLY = 20
PRIORITY_ANALYZE = 50

# Сколько HTTP-запрос ждёт задачу очереди. Решение пользователя быстрое,
# применение разбора может идти долго: перенос файлов и обложки по сети.
WAIT = 180.0
RUN_WAIT = 3600.0


class TaskQueue:
    def __init__(self, on_busy: Optional[Callable[[Optional[str]], None]] = None) -> None:
        self.on_busy = on_busy
        self._queue: queue.PriorityQueue = queue.PriorityQueue()
        self._seq = itertools.count()
        self._thread: Optional[threading.Thread] = None
        self.current: Optional[str] = None

    def start(self) -> None:
        if self._thread is not None:
            return
        self._thread = threading.Thread(target=self._loop, name="organizer", daemon=True)
        self._thread.start()

    def stop(self, timeout: float = 10.0) -> None:
        if self._thread is None:
            return
        self._queue.put((-1, next(self._seq), "stop", None, None))
        self._thread.join(timeout=timeout)
        self._thread = None
        while True:
            try:
                _, _, _, _, future = self._queue.get_nowait()
            except queue.Empty:
                break
            if future is not None:
                future.cancel()

    def submit(self, priority: int, label: str, fn: Callable[[], Any]) -> Future:
        future: Future = Future()
        self._queue.put((priority, next(self._seq), label, fn, future))
        return future

    def pending(self) -> int:
        return self._queue.qsize()

    def _loop(self) -> None:
        while True:
            _, _, label, fn, future = self._queue.get()
            if fn is None:
                break
            if not future.set_running_or_notify_cancel():
                continue
            self.current = label
            self._notify(label)
            try:
                future.set_result(fn())
            except BaseException as exc:  # noqa: BLE001
                log.debug("задача %s завершилась ошибкой: %s", label, exc)
                future.set_exception(exc)
            finally:
                self.current = None
                if self._queue.empty():
                    self._notify(None)

    def _notify(self, label: Optional[str]) -> None:
        if self.on_busy is None:
            return
        try:
            self.on_busy(label)
        except Exception:  # noqa: BLE001
            log.exception("обработчик занятости очереди упал")
