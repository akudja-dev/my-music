"""Шина событий."""

from __future__ import annotations

import asyncio
import logging
import threading
import time

import pytest

from mymusic.events import QUEUE_LIMIT, EventBus

pytestmark = pytest.mark.any_events


def test_publish_reaches_subscriber_from_thread():
    bus = EventBus()

    async def scenario():
        bus.bind(asyncio.get_running_loop())
        queue = bus.subscribe()
        threading.Thread(target=bus.publish, args=("job", {"id": 1})).start()
        return await asyncio.wait_for(queue.get(), 2)

    message = asyncio.run(scenario())
    assert message["type"] == "job"
    assert message["data"] == {"id": 1}
    assert isinstance(message["ts"], float)


def test_unsubscribed_queue_gets_nothing():
    bus = EventBus()

    async def scenario():
        bus.bind(asyncio.get_running_loop())
        queue = bus.subscribe()
        bus.unsubscribe(queue)
        bus.publish("job", {})
        await asyncio.sleep(0.05)
        return queue.qsize()

    assert asyncio.run(scenario()) == 0


def test_listener_called_without_loop():
    bus = EventBus()
    seen = []
    bus.add_listener(seen.append)
    bus.publish("x", {"a": 1})
    assert seen[0]["data"] == {"a": 1}


def test_throttled_keeps_first_and_last():
    bus = EventBus(throttle_interval=0.05)
    seen = []
    bus.add_listener(seen.append)
    for index in range(10):
        bus.publish_throttled("item-1", "progress", {"p": index})
    time.sleep(0.2)
    values = [message["data"]["p"] for message in seen]
    assert values[0] == 0
    assert values[-1] == 9
    assert len(values) <= 3


def test_supersede_drops_pending():
    bus = EventBus(throttle_interval=0.05)
    seen = []
    bus.add_listener(seen.append)
    bus.publish_throttled("k", "progress", {"p": 1})
    bus.publish_throttled("k", "progress", {"p": 2})
    bus.publish("item", {"state": "done"}, supersede="k")
    time.sleep(0.15)
    assert [message["type"] for message in seen] == ["progress", "item"]


def test_failing_listener_does_not_break_others():
    bus = EventBus()
    seen = []

    def broken(message):
        raise RuntimeError("boom")

    bus.add_listener(broken)
    bus.add_listener(seen.append)
    bus.publish("x", {})
    assert len(seen) == 1


def test_overflow_is_logged_not_silent(caplog):
    bus = EventBus()

    async def scenario():
        bus.bind(asyncio.get_running_loop())
        queue = bus.subscribe()
        for _ in range(QUEUE_LIMIT):
            queue.put_nowait({"type": "filler", "data": {}, "ts": 0.0})
        with caplog.at_level(logging.WARNING, logger="mymusic.events"):
            bus.publish("job", {"id": 1})
            await asyncio.sleep(0.05)
        return queue.qsize()

    # Память сервера ограничена, но потеря события должна быть видна в логе.
    assert asyncio.run(scenario()) == QUEUE_LIMIT
    assert any("переполнена" in record.getMessage() for record in caplog.records)
