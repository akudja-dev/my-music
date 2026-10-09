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
