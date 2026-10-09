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
