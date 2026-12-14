<p align="center">
  <img src="docs/assets/icon.png" alt="My Music logo" width="96" />
</p>

<h1 align="center">My Music</h1>

<p align="center">
  <b>Download music and keep your library tidy.</b><br />
  A Windows 11 desktop app that fetches audio with yt-dlp and files it away with MusicBrainz metadata, tags, and cover art.
</p>

<p align="center">
  <a href="https://github.com/polnikov/my-music/actions/workflows/ci.yml"><img src="https://github.com/polnikov/my-music/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/polnikov/my-music/releases/latest"><img src="https://img.shields.io/github/v/release/polnikov/my-music" alt="Latest release" /></a>
  <a href="https://github.com/polnikov/my-music/releases/latest"><img src="https://img.shields.io/github/downloads/polnikov/my-music/total" alt="Downloads" /></a>
  <img src="https://img.shields.io/badge/platform-Windows%2011-blue" alt="Platform" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="License" /></a>
</p>

<p align="center">
  <a href="https://github.com/polnikov/my-music/releases/latest"><b>Download</b></a>
   · 
  <a href="#features">Features</a>
   · 
  <a href="#how-it-works">How it works</a>
   · 
  <a href="#development">Development</a>
</p>

---

## Screenshots

Choose your language on first launch, then switch between Russian and English at any time.

![Language picker](docs/screenshots/language.png)

| Download | Organize |
| --- | --- |
| ![Download](docs/screenshots/download.png) | ![Organize](docs/screenshots/organize.png) |

| Queue | Settings |
| --- | --- |
| ![Queue](docs/screenshots/queue.png) | ![Settings](docs/screenshots/settings.png) |

## Features

- **Download** - paste a link or search, preview tracks and playlists with playback, predict the release on MusicBrainz, keep the original format or convert to MP3/M4A, use presets, split by chapters, and cut sponsor segments with SponsorBlock.
- **Queue** - track progress, pause, resume, retry, review history, and get Windows notifications.
- **Organize** - resolve uncertain releases by comparing candidates, review an inbox of unsorted files, scan any folder with a before/after plan, and roll back anything from the run journal.
- **Library** - point at a local folder or a network share (`\\server\music`). Finished downloads land next to existing artist folders. The preview marks tracks you already own and skips them; after download a Chromaprint fingerprint catches duplicates filed under a different name.
- **Settings** - library paths and templates with a live example, cookies and a YouTube access check, Last.fm and AcoustID keys, tool installation (ffmpeg, a JS runtime, fpcalc), and in-place yt-dlp updates.
- **Language** - Russian and English interface, chosen on first launch and switchable at any time.

## How it works

```
Tauri (Rust) window
  React UI  ->  REST + WebSocket on 127.0.0.1  ->  Python service (FastAPI)
                                                  ├─ DownloadManager  -> yt-dlp
                                                  ├─ OrganizerService -> music-tidy
                                                  └─ SQLite: queue, history, settings
```

The window embeds a self-contained Python runtime, so users install a single `.exe`. Every change to your files is journaled and reversible.

## Download and install

Grab the latest `My Music_<version>_x64-setup.exe` from the [Releases](https://github.com/polnikov/my-music/releases) page. The installer is per-user and does not need admin rights.

The build is unsigned, so Windows SmartScreen may warn on the first run. Choose **More info -> Run anyway**.

## Built with

My Music stands on these projects:

| | Project | Used for |
| --- | --- | --- |
| <img src="https://tauri.app/favicon.svg" width="20" /> | [Tauri](https://tauri.app) | Desktop shell and window |
| <img src="https://react.dev/favicon.ico" width="20" /> | [React](https://react.dev), [Vite](https://vite.dev), [Tailwind CSS](https://tailwindcss.com), [shadcn/ui](https://ui.shadcn.com) | Interface |
| <img src="https://fastapi.tiangolo.com/img/favicon.png" width="20" /> | [FastAPI](https://fastapi.tiangolo.com) and [Python](https://www.python.org) | Background service |
| | [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [yt-dlp-ejs](https://pypi.org/project/yt-dlp-ejs/) | Downloading from YouTube, YouTube Music, SoundCloud, Bandcamp and hundreds of other sites |
| | [music-tidy](backend/vendor/music-tidy) | Library organization, tags, covers |
| | [MusicBrainz](https://musicbrainz.org) and [Cover Art Archive](https://coverartarchive.org) | Release matching and cover art |
| | [Last.fm](https://www.last.fm) and [AcoustID](https://acoustid.org) | Genres and audio fingerprints |
| | [Chromaprint](https://acoustid.org/chromaprint) and [ffmpeg](https://ffmpeg.org) | Fingerprints and audio processing |
| | [SponsorBlock](https://sponsor.ajay.app) | Cutting non-musical segments |
| | [ytmusicapi](https://github.com/sigma67/ytmusicapi) and [Deno](https://deno.com) | YouTube Music search and yt-dlp JS runtime |

## Development

```powershell
# backend
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -c ..\scripts\runtime-constraints.txt -e vendor\music-tidy
.venv\Scripts\python.exe -m pip install -c ..\scripts\runtime-constraints.txt -e ".[dev]"

# interface + shell
cd ..\app
pnpm install
pnpm tauri dev
```

Checks: `pnpm test`, `pnpm build`, `pnpm lint`, `cargo test` (in `app/src-tauri`), `python -m pytest -q` (in `backend`). Full pre-commit run: `scripts/check.ps1`.

Building an installer:

```powershell
.\scripts\build-runtime.ps1
cd app; pnpm tauri build
```

More detail lives in [app/README.md](app/README.md) and [backend/README.md](backend/README.md).

## Data

Everything is stored under `%LOCALAPPDATA%\MyMusic`: `app.db` (settings, jobs, history, run journals), `musictidy\` (cache, journals, cover backup), `runtime\packages\` (updated yt-dlp), `tools\`, `logs\`.

## Releases and versioning

My Music follows [Semantic Versioning](https://semver.org). The version lives in `app/package.json` and is mirrored to the Tauri shell, Cargo, and the Python package:

```powershell
node scripts/version.mjs set 0.2.0   # write one version everywhere
node scripts/version.mjs check       # verify they are in sync
```

Pushing a `v*.*.*` tag triggers [.github/workflows/release.yml](.github/workflows/release.yml), which builds the Windows installer and publishes a GitHub release automatically. See [CHANGELOG.md](CHANGELOG.md) for release notes.

## License

Released under the [MIT License](LICENSE).

