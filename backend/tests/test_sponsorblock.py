"""SponsorBlock не должен ломать загрузку, если сервис недоступен."""

from __future__ import annotations

import requests

from mymusic.downloads.errors import classify_error
from mymusic.downloads.sponsorblock import SponsorBlockGate


def test_sponsorblock_error_has_own_code():
    text = ("ERROR: Preprocessing: Unable to communicate with SponsorBlock API: "
            "Connection to sponsor.ajay.app timed out. (connect timeout=30.0)")
    error = classify_error(text)
    assert error.code == "sponsorblock"


def test_gate_available_when_service_answers():
    calls = []

    def get(url, **kwargs):
        calls.append(url)
        return object()

    gate = SponsorBlockGate(get=get)
    assert gate.available() is True
    assert gate.available() is True
    assert len(calls) == 1


def test_gate_unavailable_on_network_error():
    def get(url, **kwargs):
        raise requests.ConnectTimeout("timed out")

    assert SponsorBlockGate(get=get).available() is False


def test_mark_down_until_ttl_expires():
    now = [0.0]
    gate = SponsorBlockGate(get=lambda url, **kwargs: object(), ttl=60, clock=lambda: now[0])
    assert gate.available() is True
    gate.mark_down()
    assert gate.available() is False
    now[0] = 61
    assert gate.available() is True
