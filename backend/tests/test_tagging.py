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


def test_fetch_cover_goes_through_the_proxy():
    seen = []

    class Response:
        status_code = 200
        content = png((600, 600))

    def get(url, **kwargs):
        seen.append(kwargs.get("proxies"))
        return Response()

    fetch_cover("https://x", get=get, proxy="http://proxy.example.com:3128")
    fetch_cover("https://x", get=get)
    assert seen == [{"http": "http://proxy.example.com:3128", "https": "http://proxy.example.com:3128"}, None]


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
