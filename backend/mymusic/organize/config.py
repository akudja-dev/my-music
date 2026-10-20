"""Конфигурация music-tidy из настроек приложения."""

from __future__ import annotations

import os
from typing import Optional

from musictidy.config import Config, Credentials

from ..keystore import SecretStore
from ..paths import AppPaths
from ..settings import Settings

# MusicBrainz просит указывать контакт в User-Agent; без настройки хотя бы имя приложения.
FALLBACK_CONTACT = "mymusic-desktop"
PATH_TEMPLATES = ("album_dir", "compilation_dir", "track_file", "multidisc_file", "loose_dir", "loose_file")


def build_config(
    settings: Settings,
    paths: AppPaths,
    secrets: SecretStore,
    *,
    fpcalc: Optional[str] = None,
    for_downloads: bool = False,
    mode: str = "normal",
    covers: bool = True,
    lastfm: Optional[bool] = None,
    fingerprint: Optional[bool] = None,
) -> Config:
    library, organize = settings.library, settings.organize
    config = Config(work_dir=paths.musictidy, bin_dir=paths.tools)
    for name in PATH_TEMPLATES:
        setattr(config.paths, name, getattr(library, name))
    # Исполнитель в библиотеке уже лежит под своим именем: близнецы ему не нужны.
    config.paths.reuse_existing_dirs = True
    config.matching.auto_accept = organize.auto_accept
    config.matching.ask_below = organize.ask_below
    config.covers.embed = organize.embed_covers
    config.covers.save_file = organize.save_cover_file
    config.covers.cover_art_archive = organize.cover_art_archive
    config.covers.artist_image = organize.artist_image
    config.covers.embed_artist_image = organize.embed_artist_image
    config.covers.min_size = organize.cover_min_size
    config.covers.max_size = organize.cover_max_size
    # У свежескачанного встроена миниатюра ролика: её заменяем официальной.
    config.covers.replace_existing = for_downloads
    skip = list(config.behavior.skip_dirs)
    for extra in (library.inbox_name, ".tmp"):
        if extra not in skip:
            skip.append(extra)
    config.behavior.skip_dirs = skip
    config.behavior.move_unmatched = False
    use_lastfm = organize.use_lastfm if lastfm is None else lastfm
    use_fingerprint = organize.use_fingerprint if fingerprint is None else fingerprint
    config.behavior.lastfm_genres = use_lastfm
    config.network.contact_email = organize.contact_email.strip() or FALLBACK_CONTACT
    config.credentials = Credentials(
        lastfm_api_key=secrets.get("lastfm_api_key") or "",
        acoustid_api_key=secrets.get("acoustid_api_key") or "",
    )
    config.dry_run = False
    config.assume_yes = False
    config.remember_choices = True
    config.use_covers = covers and (organize.embed_covers or organize.save_cover_file)
    config.use_lastfm = use_lastfm
    config.fingerprint_only = mode == "fingerprint_only"
    config.use_fingerprint = use_fingerprint or config.fingerprint_only
    config.rename_only = mode == "rename_only"
    if config.rename_only:
        config.use_fingerprint = False
        config.use_lastfm = False
        config.use_covers = False
    if fpcalc:
        # Fingerprinter music-tidy сначала смотрит переменную FPCALC.
        os.environ["FPCALC"] = fpcalc
    return config
