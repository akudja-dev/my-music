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
    return YTMusicSource(lambda proxies=None: client)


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


def test_client_goes_through_the_proxy_and_is_rebuilt_when_it_changes():
    built = []
    setting = {"proxy": "socks5://127.0.0.1:1080"}

    def factory(proxies):
        built.append(proxies)
        return FakeYTMusicClient()

    music = YTMusicSource(factory, proxy=lambda: setting["proxy"])
    music.search_songs("one")
    music.search_songs("two")
    assert built == [{"http": "socks5://127.0.0.1:1080", "https": "socks5://127.0.0.1:1080"}]
    setting["proxy"] = None
    music.search_songs("three")
    assert built[1:] == [None]


def test_socks_proxies_are_supported():
    # requests ходит через socks5:// только с PySocks; без него поиск падал бы с InvalidSchema.
    import socks  # noqa: F401
