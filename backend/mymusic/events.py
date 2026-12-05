"""Шина событий: потоки публикуют, клиенты WebSocket получают.

Публиковать можно из любого потока: доставка в asyncio-очереди подписчиков
идёт через call_soon_threadsafe цикла сервера. Частые события (прогресс)
прореживаются по ключу: не чаще interval, последнее значение не теряется.
"""

from __future__ import annotations

import asyncio
import logging
import threading
import time
from typing import Any, Callable, Optional

log = logging.getLogger("mymusic.events")

Message = dict[str, Any]
# Медленный клиент не должен копить память сервера бесконечно.
QUEUE_LIMIT = 1000
# Как часто писать о переполнении: иначе лог сам станет причиной тормозов.
OVERFLOW_LOG_INTERVAL = 30.0


class EventBus:
    def __init__(self, throttle_interval: float = 0.25) -> None:
        self.interval = throttle_interval
        self._loop: Optional[asyncio.AbstractEventLoop] = None
        self._queues: set[asyncio.Queue] = set()
        self._listeners: list[Callable[[Message], None]] = []
        self._lock = threading.Lock()
        self._pending: dict[str, tuple[str, dict[str, Any]]] = {}
        self._last_sent: dict[str, float] = {}
        self._timers: dict[str, threading.Timer] = {}
        self._overflow_at: dict[int, float] = {}

    def bind(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    def add_listener(self, listener: Callable[[Message], None]) -> None:
        """Синхронный слушатель в потоке публикации: для тестов и внутренних нужд."""
        self._listeners.append(listener)

    def publish(self, type_: str, data: dict[str, Any], *, supersede: Optional[str] = None) -> None:
        """Событие сразу. supersede отменяет ждущее прореженное событие с этим ключом."""
        if supersede is not None:
            with self._lock:
                timer = self._timers.pop(supersede, None)
                self._pending.pop(supersede, None)
                self._last_sent.pop(supersede, None)
            if timer:
                timer.cancel()
        self._deliver({"type": type_, "data": data, "ts": time.time()})

    def publish_throttled(self, key: str, type_: str, data: dict[str, Any]) -> None:
        now = time.monotonic()
        with self._lock:
            last = self._last_sent.get(key)
            if key not in self._timers and (last is None or now - last >= self.interval):
                self._last_sent[key] = now
                send_now = True
            else:
                send_now = False
                self._pending[key] = (type_, data)
                if key not in self._timers:
                    delay = max(0.0, self.interval - (now - (last if last is not None else now)))
                    timer = threading.Timer(delay, self._flush, args=(key,))
                    timer.daemon = True
                    self._timers[key] = timer
                    timer.start()
        if send_now:
            self._deliver({"type": type_, "data": data, "ts": time.time()})

    def _flush(self, key: str) -> None:
        with self._lock:
            self._timers.pop(key, None)
            pending = self._pending.pop(key, None)
            if pending:
                self._last_sent[key] = time.monotonic()
        if pending:
            type_, data = pending
            self._deliver({"type": type_, "data": data, "ts": time.time()})

    def _deliver(self, message: Message) -> None:
        for listener in list(self._listeners):
            try:
                listener(message)
            except Exception:  # noqa: BLE001
                log.exception("слушатель события упал")
        loop = self._loop
        if loop is None or loop.is_closed():
            return
        try:
            loop.call_soon_threadsafe(self._fanout, message)
        except RuntimeError:
            # Цикл уже остановлен: сервер завершается.
            pass

    def _fanout(self, message: Message) -> None:
        for queue in list(self._queues):
            if queue.qsize() < QUEUE_LIMIT:
                queue.put_nowait(message)
            else:
                self._report_overflow(queue, message)

    def _report_overflow(self, queue: asyncio.Queue, message: Message) -> None:
        """Медленный клиент теряет события: молча дропать нельзя, это видно в логе."""
        now = time.monotonic()
        key = id(queue)
        with self._lock:
            last = self._overflow_at.get(key, 0.0)
            if now - last < OVERFLOW_LOG_INTERVAL:
                return
            self._overflow_at[key] = now
        log.warning("очередь подписчика переполнена (%s), событие %s потеряно; клиенту нужен ресинк",
                    QUEUE_LIMIT, message.get("type"))

    def subscribe(self) -> asyncio.Queue:
        """Вызывать из потока цикла событий."""
        queue: asyncio.Queue = asyncio.Queue()
        self._queues.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue) -> None:
        self._queues.discard(queue)
        with self._lock:
            self._overflow_at.pop(id(queue), None)

    def close(self) -> None:
        with self._lock:
            timers = list(self._timers.values())
            self._timers.clear()
            self._pending.clear()
        for timer in timers:
            timer.cancel()
