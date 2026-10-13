"""Превью ссылок и поиск."""

from __future__ import annotations

import pytest
from fakes import FakeYTMusicClient, make_fake_ydl

from mymusic.downloads.probe import Prober, ProbeError
from mymusic.downloads.ytmusic import YTMusicSource

VIDEO_URL = "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
VIDEO = {
    "id": "dQw4w9WgXcQ", "extractor_key": "Youtube", "webpage_url": VIDEO_URL,
    "title": "Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)",
    "uploader": "Rick Astley", "duration": 213, "thumbnail": "https://i.ytimg.com/vi/x/maxres.webp",
    "formats": [
        {"format_id": "sb0", "ext": "mhtml", "vcodec": "none", "acodec": "none", "protocol": "mhtml"},
        {"format_id": "140", "ext": "m4a", "vcodec": "none", "acodec": "mp4a.40.2", "abr": 129.5,
         "protocol": "https", "filesize": 3449447, "url": "https://media/140"},
        {"format_id": "251", "ext": "webm", "vcodec": "none", "acodec": "opus", "abr": 128.9,
         "protocol": "https", "filesize": 3433755, "url": "https://media/251"},
        {"format_id": "18", "ext": "mp4", "vcodec": "avc1", "acodec": "mp4a.40.2", "protocol": "https"},
    ],
    "chapters": [{"title": "Intro", "start_time": 0, "end_time": 10},
                 {"title": None, "start_time": 10, "end_time": 213}],
}
PLAYLIST_URL = "https://www.youtube.com/playlist?list=PL123"
PLAYLIST = {
    "_type": "playlist", "id": "PL123", "title": "Mix", "uploader": "Someone", "extractor_key": "YoutubeTab",
    "entries": [
        {"_type": "url", "ie_key": "Youtube", "id": "a1", "url": "https://www.youtube.com/watch?v=a1",
         "title": "Band A - First", "duration": 100, "channel": "Band A",
         "thumbnails": [{"url": "https://i/a1-small"}, {"url": "https://i/a1-big"}]},
        {"_type": "url", "ie_key": "Youtube", "id": "a2", "url": "https://www.youtube.com/watch?v=a2",
         "title": "[Private video]", "duration": None},
        None,
    ],
}
ALBUM_DETAIL = {
    "title": "Animals", "year": "1977", "artists": [{"name": "Pink Floyd"}],
    "thumbnails": [{"url": "https://lh3.googleusercontent.com/c=w120-h120-l90-rj"}],
    "audioPlaylistId": "OLAK5uy_animals",
    "tracks": [
        {"videoId": "t1", "title": "Pigs on the Wing 1", "artists": [{"name": "Pink Floyd"}],
         "trackNumber": 1, "duration_seconds": 85, "isAvailable": True},
        {"videoId": "t2", "title": "Dogs", "artists": [{"name": "Pink Floyd"}],
         "trackNumber": 2, "duration_seconds": 1024, "isAvailable": True},
    ],
}


class Factory:
    def __init__(self, responses):
        self.ydl_class = make_fake_ydl(responses)

    def create(self, extra=None):
        return self.ydl_class({"skip_download": True, **(extra or {})})


def make_prober(responses=None, ytmusic=None, downloaded=(), clock=None):
    client = ytmusic or FakeYTMusicClient()
    kwargs = {"clock": clock} if clock else {}
    return Prober(Factory(responses or {}), YTMusicSource(lambda proxies=None: client),
                  lambda extractor, video_id: (extractor, video_id) in downloaded, **kwargs)


def test_single_video():
    prober = make_prober({VIDEO_URL: VIDEO})
    result = prober.probe(VIDEO_URL)
    assert result.kind == "single"
    entry = result.entries[0]
    assert (entry.tags.artist, entry.tags.title) == ("Rick Astley", "Never Gonna Give You Up")
    # Порядок yt-dlp (лучший последним) сохраняется: bestaudio выберет Opus 251,
    # хотя у AAC 140 битрейт чуть выше. Превью должно обещать то, что скачается.
    assert [f.format_id for f in result.formats] == ["251", "140"]
    assert [c.title for c in result.chapters] == ["Intro", "Часть 2"]
    assert prober.get(result.probe_id) == result
    assert prober.raw(result.probe_id, "dQw4w9WgXcQ")["id"] == "dQw4w9WgXcQ"


def test_playlist_flat_entries():
    prober = make_prober({PLAYLIST_URL: PLAYLIST}, downloaded={("youtube", "a1")})
    result = prober.probe(PLAYLIST_URL)
    assert result.kind == "playlist"
    assert result.is_album is False
    assert [e.id for e in result.entries] == ["a1", "a2"]
    assert result.entries[0].index == 1
    assert result.entries[0].thumbnail == "https://i/a1-big"
    assert result.entries[0].tags.artist == "Band A"
    assert result.entries[0].already_downloaded is True
    assert result.entries[1].available is False


def test_youtube_music_album_browse_url():
    client = FakeYTMusicClient(album_details={"MPREb_animals": ALBUM_DETAIL})
    prober = make_prober({}, ytmusic=client)
    result = prober.probe("https://music.youtube.com/browse/MPREb_animals")
    assert result.kind == "playlist" and result.is_album is True
    assert result.album.album == "Animals" and result.album.albumartist == "Pink Floyd"
    assert result.cover_url.endswith("=w1200-h1200-l90-rj")
    second = result.entries[1]
    assert second.url == "https://www.youtube.com/watch?v=t2"
    assert (second.tags.tracknumber, second.tags.tracktotal, second.tags.year) == (2, 2, 1977)


def test_olak_playlist_is_resolved_to_album():
    client = FakeYTMusicClient(album_details={"MPREb_animals": ALBUM_DETAIL},
                               browse_ids={"OLAK5uy_animals": "MPREb_animals"})
    result = make_prober({}, ytmusic=client).probe(
        "https://music.youtube.com/playlist?list=OLAK5uy_animals")
    assert result.is_album is True
    assert result.title == "Animals"


def test_video_inside_playlist_is_single_with_hint():
    url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123"
    result = make_prober({url: VIDEO}).probe(url)
    assert result.kind == "single"
    assert result.playlist_url == "https://www.youtube.com/playlist?list=PL123"


def test_bad_url():
    with pytest.raises(ProbeError) as caught:
        make_prober().probe("not a link")
    assert caught.value.error.code == "bad_url"


def test_ytdlp_error_is_classified():
    from yt_dlp.utils import DownloadError

    url = "https://www.youtube.com/watch?v=blocked"
    prober = make_prober({url: DownloadError("ERROR: [youtube] blocked: Sign in to confirm you're not a bot")})
    with pytest.raises(ProbeError) as caught:
        prober.probe(url)
    assert caught.value.error.code == "sign_in"


def test_cache_expires():
    now = [0.0]
    prober = make_prober({VIDEO_URL: VIDEO}, clock=lambda: now[0])
    result = prober.probe(VIDEO_URL)
    now[0] = Prober.TTL + 1
    assert prober.get(result.probe_id) is None


def test_search_sources():
    song = {"videoId": "s1", "title": "Song", "artists": [{"name": "A"}], "duration_seconds": 100}
    album = {"browseId": "MPREb_1", "title": "Album", "artists": [{"name": "A"}], "year": "2001"}
    youtube = {"_type": "playlist", "entries": [
        {"id": "y1", "url": "https://www.youtube.com/watch?v=y1", "title": "Video", "channel": "Ch", "duration": 50}]}
    prober = make_prober({"ytsearch20:hello": youtube}, ytmusic=FakeYTMusicClient(songs=[song], albums=[album]))
    assert prober.search("hello", "ytmusic_songs").items[0].url == "https://www.youtube.com/watch?v=s1"
    assert prober.search("hello", "ytmusic_albums").items[0].kind == "album"
    video = prober.search("hello", "youtube").items[0]
    assert (video.kind, video.artist, video.duration) == ("video", "Ch", 50)
    with pytest.raises(ProbeError):
        prober.search("  ", "youtube")


def test_check_access_ok_and_failing():
    song = {"videoId": "dQw4w9WgXcQ", "title": "Song", "artists": [{"name": "A"}]}
    ok = make_prober({VIDEO_URL: VIDEO}, ytmusic=FakeYTMusicClient(songs=[song])).check_access()
    assert ok["ok"] is True and ok["url"] == VIDEO_URL
    from yt_dlp.utils import DownloadError

    failing = make_prober({VIDEO_URL: DownloadError("Sign in to confirm you're not a bot")},
                          ytmusic=FakeYTMusicClient(songs=[song])).check_access()
    assert failing["ok"] is False and failing["error"]["code"] == "sign_in"
