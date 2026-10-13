"""Миниатюры обложек релизов: кэш на диске, Cover Art Archive, запасной Deezer."""

from __future__ import annotations

import io

import pytest
from PIL import Image

from mymusic.organize.covers import ReleaseCovers

MBID = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
CAA = f"https://coverartarchive.org/release/{MBID}"
DEEZER = "https://api.deezer.com/search/album"
# Deezer сверяет исполнителя и название: у результата они те же, что в запросе.
DEEZER_ALBUM = {"artist": {"name": "Band"}, "title": "Album", "cover_xl": "https://dz/y.jpg"}


def jpeg(size: int = 600) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", (size, size), (200, 40, 90)).save(buffer, "JPEG")
    return buffer.getvalue()


class FakeHttp:
    """Ответы по адресу без сети; calls помнит, куда ходили."""

    def __init__(self, json=None, blobs=None):
        self.json = json or {}
        self.blobs = blobs or {}
        self.calls = []

    def get_json(self, url, params=None, limiter=None, use_cache=True):
        self.calls.append(url)
        return self.json.get(url)

    def get_bytes(self, url, params=None, limiter=None, use_cache=False):
        self.calls.append(url)
        return self.blobs.get(url)


def caa_listing(url: str) -> dict:
    return {"images": [{"front": True, "thumbnails": {"250": url}}]}


def test_cover_from_caa_is_resized_and_cached(tmp_path):
    http = FakeHttp({CAA: caa_listing("https://caa/x.jpg")}, {"https://caa/x.jpg": jpeg()})
    covers = ReleaseCovers(tmp_path / "covers", "test", http=http)
    data = covers.get(MBID, "Band", "Album")
    assert Image.open(io.BytesIO(data)).size == (250, 250)
    calls = len(http.calls)
    assert covers.get(MBID, "Band", "Album") == data
    assert len(http.calls) == calls


def test_deezer_when_caa_image_is_unreachable(tmp_path):
    http = FakeHttp(
        {CAA: caa_listing("https://archive/x.jpg"), DEEZER: {"data": [DEEZER_ALBUM]}},
        {"https://dz/y.jpg": jpeg(1000)},
    )
    covers = ReleaseCovers(tmp_path / "covers", "test", http=http)
    assert covers.get(MBID, "Band", "Album") is not None
    assert "https://archive/x.jpg" in http.calls and "https://dz/y.jpg" in http.calls


def test_miss_is_remembered_and_bad_id_rejected(tmp_path):
    http = FakeHttp()
    covers = ReleaseCovers(tmp_path / "covers", "test", http=http)
    assert covers.get(MBID, "Band", "Album") is None
    calls = len(http.calls)
    assert covers.get(MBID, "Band", "Album") is None
    assert len(http.calls) == calls
    with pytest.raises(LookupError):
        covers.get("../app.db")


def test_release_cover_route(client, ctx, tmp_path):
    assert isinstance(ctx.covers, ReleaseCovers)
    http = FakeHttp({CAA: caa_listing("https://caa/x.jpg")}, {"https://caa/x.jpg": jpeg()})
    ctx.covers = ReleaseCovers(tmp_path / "covers", "test", http=http)
    response = client.get(f"/api/covers/release/{MBID}", params={"artist": "Band", "album": "Album"})
    assert response.status_code == 200 and response.headers["content-type"] == "image/jpeg"
    assert client.get("/api/covers/release/0383dadf-2a4e-4d10-a46a-000000000000").status_code == 404
    assert client.get("/api/covers/release/nope").status_code == 404


ITUNES = "https://itunes.apple.com/search"


def test_itunes_when_caa_and_deezer_have_nothing(tmp_path):
    song = {"artistName": "Band", "collectionName": "Album", "artworkUrl100": "https://mz/a.jpg/100x100bb.jpg"}
    http = FakeHttp({ITUNES: {"results": [song]}}, {"https://mz/a.jpg/250x250bb.jpg": jpeg(250)})
    covers = ReleaseCovers(tmp_path / "covers", "test", http=http)
    assert covers.get(MBID, "Band", "Album") is not None
    assert http.calls.index(DEEZER) < http.calls.index(ITUNES)


def test_switched_off_archive_is_not_asked(tmp_path):
    http = FakeHttp(
        {CAA: caa_listing("https://caa/x.jpg"), DEEZER: {"data": [DEEZER_ALBUM]}},
        {"https://caa/x.jpg": jpeg(), "https://dz/y.jpg": jpeg(1000)},
    )
    covers = ReleaseCovers(tmp_path / "covers", "test", http=http)
    assert covers.get(MBID, "Band", "Album", archive=False) is not None
    assert CAA not in http.calls and "https://dz/y.jpg" in http.calls
