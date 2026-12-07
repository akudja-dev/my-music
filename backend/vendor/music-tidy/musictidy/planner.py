"""Построение плана: целевые теги, целевые пути, обложки.

Планировщик ничего не пишет на диск. Его результат можно показать
в режиме dry-run и применить позже без повторных запросов.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Optional

from .config import Config
from .covers import CoverService
from .folders import ExistingDirs
from .grouping import is_compilation
from .matching import local_title
from .models import AlbumCandidate, AlbumPlan, ReleaseMatch, RunStats, TagSet, Track, TrackPlan
from .naming import build_target, parse_filename, render_components, same_path, unique_target
from .providers.lastfm import LastFmClient
from .providers.musicbrainz import is_various_release

log = logging.getLogger("musictidy.planner")


class Planner:
    """Собирает AlbumPlan для группы файлов."""

    def __init__(
        self,
        root: Path,
        config: Config,
        covers: Optional[CoverService] = None,
        lastfm: Optional[LastFmClient] = None,
        stats: Optional[RunStats] = None,
        taken: Optional[set[str]] = None,
    ) -> None:
        self.root = root
        self.config = config
        self.covers = covers
        self.lastfm = lastfm
        self.stats = stats or RunStats()
        # Занятые в этом прогоне целевые пути. Несколько планировщиков одного
        # прогона делят набор, чтобы два файла не получили одно имя.
        self._taken: set[str] = taken if taken is not None else set()
        self._genre_cache: dict[str, Optional[str]] = {}
        self._artist_images: set[str] = set()
        self._artist_urls: dict[str, Optional[str]] = {}
        self._dirs = ExistingDirs()

    # --- Публичный вход ---------------------------------------------------

    def plan(
        self,
        candidate: AlbumCandidate,
        match: Optional[ReleaseMatch],
        status: str,
        alternatives: Optional[list[ReleaseMatch]] = None,
    ) -> AlbumPlan:
        plan = AlbumPlan(
            candidate=candidate,
            match=match,
            status=status,
            alternatives=alternatives or [],
        )
        if match is None:
            plan.reason = plan.reason or "релиз не найден"
            if self.config.behavior.move_unmatched or self.config.rename_only:
                plan.track_plans = self._plan_unmatched(candidate)
            return plan

        genre = self._genre_for(match)
        compilation = is_various_release(match) or is_compilation(candidate)
        disc_totals = _disc_totals(match)

        for index, track in enumerate(candidate.tracks):
            mb_index = match.mapping.get(index)
            mb_track = match.tracks[mb_index] if mb_index is not None else None
            if mb_track is None and not local_title(track):
                # Ни трека в релизе, ни собственного названия: писать
                # такому файлу теги альбома значит выдумать за него имя.
                plan.track_plans.append(
                    TrackPlan(
                        track=track,
                        target_path=track.path,
                        new_tags=track.tags,
                        changes={},
                        needs_art=False,
                    )
                )
                continue
            new_tags = self._build_tags(track, match, mb_track, genre, compilation, disc_totals)
            target = self._target_path(track, new_tags, match, compilation)
            plan.track_plans.append(
                TrackPlan(
                    track=track,
                    target_path=target,
                    new_tags=new_tags,
                    changes=track.tags.diff(new_tags),
                    needs_art=self.covers.needs_new_art(track) if self.covers else False,
                )
            )

        self._plan_covers(plan, match, compilation)
        return plan

    def claim_target(self, target: Path, current: Path) -> Path:
        """Занимает целевой путь в этом прогоне, при конфликте с суффиксом."""
        if not same_path(target, current):
            target = unique_target(target, self._taken)
        self._taken.add(str(target).lower())
        return target

    # --- Теги -------------------------------------------------------------

    def _build_tags(
        self,
        track: Track,
        match: ReleaseMatch,
        mb_track,
        genre: Optional[str],
        compilation: bool,
        disc_totals: dict[int, int],
    ) -> TagSet:
        fresh = TagSet(
            albumartist=match.artist or None,
            album=match.title or None,
            date=match.date or None,
            originaldate=match.originaldate or None,
            albumtype=match.albumtype,
            country=match.country,
            label=match.label,
            catalognumber=match.catalognumber,
            mb_releaseid=match.release_id or None,
            mb_releasegroupid=match.releasegroup_id,
            mb_albumartistid=match.artist_id,
            compilation=True if compilation else None,
            genre=genre,
        )
        if match.disc_count > 1:
            fresh.disctotal = match.disc_count

        if mb_track is not None:
            fresh.title = mb_track.title or None
            fresh.artist = mb_track.artist or match.artist or None
            fresh.artist = fresh.artist or None
            fresh.tracknumber = mb_track.position or None
            fresh.discnumber = mb_track.disc or None
            if match.release_id:
                fresh.tracktotal = disc_totals.get(mb_track.disc) or match.track_count or None
            fresh.mb_recordingid = mb_track.recording_id
            fresh.mb_artistid = mb_track.artist_id or match.artist_id
            fresh.isrc = mb_track.isrc
        else:
            fresh.tracktotal = match.track_count or None

        return track.tags.merged_with(fresh)

    def _genre_for(self, match: ReleaseMatch) -> Optional[str]:
        if not (self.config.behavior.lastfm_genres and self.config.use_lastfm):
            return None
        if not (self.lastfm and self.lastfm.enabled):
            return None
        key = f"{match.artist}::{match.title}".casefold()
        if key in self._genre_cache:
            return self._genre_cache[key]
        genre = self.lastfm.album_genre(match.artist, match.title, match.releasegroup_id)
        if not genre and match.artist:
            genre = self.lastfm.artist_genre(match.artist, match.artist_id)
        self._genre_cache[key] = genre
        return genre

    # --- Пути -------------------------------------------------------------

    def _template_values(self, tags: TagSet, match: ReleaseMatch) -> dict:
        return {
            "albumartist": tags.albumartist or tags.artist or "Unknown Artist",
            "artist": tags.artist or tags.albumartist or "Unknown Artist",
            "album": tags.album or "Unknown Album",
            "title": tags.title or "Unknown Title",
            # В имени папки уместнее год оригинала, а не переиздания.
            "year": match.original_year or tags.year or match.year or "",
            "date": tags.date or "",
            "track": tags.tracknumber,
            "disc": tags.discnumber,
            "genre": tags.genre or "",
            "albumtype": tags.albumtype or "",
            "country": tags.country or "",
            "label": tags.label or "",
            "catalognumber": tags.catalognumber or "",
        }

    def _target_path(
        self, track: Track, tags: TagSet, match: ReleaseMatch, compilation: bool
    ) -> Path:
        paths = self.config.paths
        values = self._template_values(tags, match)

        if compilation:
            dir_template = paths.compilation_dir
        elif not tags.album:
            dir_template = paths.loose_dir
        else:
            dir_template = paths.album_dir

        if not tags.album:
            file_template = paths.loose_file
        elif match.disc_count > 1:
            file_template = paths.multidisc_file
        else:
            file_template = paths.track_file

        target = build_target(self.root, dir_template, file_template, values, track.ext)
        if paths.reuse_existing_dirs:
            target = self._dirs.resolve(self.root, target)
        return self.claim_target(target, track.path)

    def _plan_unmatched(self, candidate: AlbumCandidate) -> list[TrackPlan]:
        """Что делать с неопознанными файлами: перенос и чистка имени.

        Теги не трогаются: релиза нет, а придумывать их из имени файла
        значит записать догадку как факт.
        """
        plans: list[TrackPlan] = []
        move = self.config.behavior.move_unmatched
        base = self.root / self.config.paths.unsorted_dir
        for track in candidate.tracks:
            if move:
                try:
                    relative = track.path.relative_to(self.root)
                except ValueError:
                    relative = Path(track.path.name)
                target = base / relative
            else:
                target = track.path

            if self.config.rename_only:
                tidy = self._tidy_name(track)
                if tidy:
                    target = target.with_name(tidy + track.ext)

            target = self.claim_target(target, track.path)
            plans.append(
                TrackPlan(
                    track=track,
                    target_path=target,
                    new_tags=track.tags,
                    changes={},
                    needs_art=False,
                )
            )
        return plans

    def _tidy_name(self, track: Track) -> Optional[str]:
        """Имя файла из тегов, иначе из разобранного имени. None если нечего."""
        parsed = parse_filename(track.path.name)
        tags = track.tags
        title = (tags.title or "").strip() or parsed.get("title")
        if not title:
            return None
        artist = (tags.artist or tags.albumartist or "").strip() or parsed.get("artist")
        number = tags.tracknumber or parsed.get("track")

        values = {"artist": artist or "", "title": title, "track": number}
        template = self.config.paths.track_file if number else self.config.paths.loose_file
        parts = render_components(template, values)
        return parts[-1] if parts else None

    # --- Обложки ----------------------------------------------------------

    def _plan_covers(self, plan: AlbumPlan, match: ReleaseMatch, compilation: bool) -> None:
        if not (self.covers and self.config.use_covers):
            return
        if not plan.track_plans:
            return

        album_dir = plan.track_plans[0].target_path.parent
        wants_embed = any(tp.needs_art for tp in plan.track_plans)
        # У псевдорелиза из одного трека альбома нет: файл едет в синглы,
        # и общий cover.jpg на всю папку описывал бы разные альбомы сразу.
        standalone = not match.release_id
        cover_target = album_dir / self.config.covers.filename
        wants_file = not standalone and self.covers.file_needs_cover(cover_target)

        if wants_embed or wants_file:
            if standalone:
                url, source = self.covers.single_cover_url(
                    match.artist, plan.track_plans[0].new_tags.title
                )
            else:
                url, source = self.covers.album_cover_url(match)
            plan.cover_url = url
            plan.cover_source = source
            if wants_file and url:
                plan.cover_target = cover_target

        if self.config.covers.artist_image and not compilation:
            artist_target = album_dir.parent / self.config.covers.artist_filename
            key = str(artist_target).lower()
            # У исполнителя может быть несколько альбомов: фото нужно одно.
            if key not in self._artist_images and not artist_target.exists():
                self._artist_images.add(key)
                url = self._artist_url(match.artist, artist_target)
                if url:
                    plan.artist_image_url = url
                    plan.artist_image_target = artist_target

        if self.config.covers.embed_artist_image and not compilation:
            artist_target = album_dir.parent / self.config.covers.artist_filename
            if artist_target.exists():
                plan.artist_art_file = artist_target
            else:
                plan.artist_art_url = self._artist_url(match.artist, artist_target)

    def _artist_url(self, artist: str, target: Path) -> Optional[str]:
        """Фото исполнителя ищется один раз на его папку за прогон: и для artist.jpg, и для файлов."""
        key = str(target).lower()
        if key not in self._artist_urls:
            self._artist_urls[key] = self.covers.artist_image_url(artist)
        return self._artist_urls[key]


def _disc_totals(match: ReleaseMatch) -> dict[int, int]:
    """Сколько треков на каждом диске релиза."""
    totals: dict[int, int] = {}
    for mb_track in match.tracks:
        totals[mb_track.disc] = totals.get(mb_track.disc, 0) + 1
    return totals
