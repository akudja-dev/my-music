import type {
  Candidate,
  Entry,
  FormatInfo,
  HistoryItem,
  Prediction,
  Preset,
  ProbeResult,
  SearchItem,
} from "@/api/downloads"
import type { DecisionSummary, Health, Job, JobItem, Settings } from "@/api/types"
import type { RuntimeInfo, ToolStatus, Tools } from "@/api/settings"
import type { Group, GroupFile, InboxFile, TrackRef } from "@/api/organize"
import type { Journal, Plan, Run, TrackPlan } from "@/api/runs"

export function makeItem(overrides: Partial<JobItem> = {}): JobItem {
  return {
    id: "i1",
    job_id: "j1",
    idx: 1,
    url: "https://youtu.be/x",
    extractor: "Youtube",
    video_id: "x",
    title: "Song",
    tags: {
      title: "Song",
      artist: "Band",
      album: null,
      albumartist: null,
      year: null,
      tracknumber: null,
      tracktotal: null,
      discnumber: null,
    },
    cover_url: null,
    duration: 200,
    state: "queued",
    stage: null,
    progress: 0,
    downloaded_bytes: null,
    total_bytes: null,
    speed: null,
    eta: null,
    file_path: null,
    final_path: null,
    keep_duplicate: false,
    organize_note: null,
    error: null,
    updated_at: "2026-10-10T12:00:00",
    ...overrides,
  }
}

export function makeJob(overrides: Partial<Job> = {}): Job {
  const items = overrides.items ?? [makeItem()]
  return {
    id: "j1",
    created_at: "2026-10-10T12:00:00",
    updated_at: "2026-10-10T12:00:00",
    source_url: "https://youtu.be/x",
    title: "Song",
    subtitle: "Band",
    thumbnail: null,
    kind: "single",
    mode: "tracks",
    options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    album: null,
    folder: "",
    state: "queued",
    organize_state: null,
    organize_summary: null,
    journal: null,
    hidden: false,
    items,
    progress: 0,
    counts: { total: items.length, done: 0, failed: 0, active: 0, queued: items.length },
    ...overrides,
  }
}

export function makeDecision(overrides: Partial<DecisionSummary> = {}): DecisionSummary {
  return {
    group_id: "g1",
    job_id: "j1",
    title: "Band - Album",
    files: ["C:\\Music\\_inbox\\a.opus"],
    created_at: "2026-10-10T12:00:00",
    thumbnail: null,
    ...overrides,
  }
}

export function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "e1",
    url: "https://www.youtube.com/watch?v=e1",
    extractor: "youtube",
    title: "Band - Song (Official Video)",
    duration: 215,
    thumbnail: "https://i.ytimg.com/vi/e1/hqdefault.jpg",
    cover_url: null,
    uploader: "Band",
    index: null,
    tags: {
      title: "Song",
      artist: "Band",
      album: null,
      albumartist: null,
      year: null,
      tracknumber: null,
      tracktotal: null,
      discnumber: null,
    },
    already_downloaded: false,
    available: true,
    ...overrides,
  }
}

export function makeFormat(overrides: Partial<FormatInfo> = {}): FormatInfo {
  return {
    format_id: "251",
    ext: "webm",
    acodec: "opus",
    abr: 160,
    asr: 48000,
    filesize: 3_500_000,
    protocol: "https",
    ...overrides,
  }
}

export function makeProbe(overrides: Partial<ProbeResult> = {}): ProbeResult {
  const entries = overrides.entries ?? [makeEntry()]
  return {
    probe_id: "p1",
    kind: "single",
    source_url: "https://www.youtube.com/watch?v=e1",
    extractor: "youtube",
    title: "Band - Song (Official Video)",
    uploader: "Band",
    thumbnail: "https://i.ytimg.com/vi/e1/hqdefault.jpg",
    cover_url: null,
    is_album: false,
    album: null,
    entries,
    formats: [makeFormat()],
    chapters: [],
    duration_total: 215,
    playlist_url: null,
    ...overrides,
  }
}

export function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    onboarded: true,
    library: {
      root: "C:\\Music",
      inbox_name: "_inbox",
      collection: null,
      album_dir: "{albumartist}/{album} ({year})",
      compilation_dir: "Various Artists/{album} ({year})",
      track_file: "{track:02d} - {title}",
      multidisc_file: "{disc}-{track:02d} - {title}",
      loose_dir: "{albumartist}/Singles",
      loose_file: "{artist} - {title}",
    },
    download: {
      preset_id: "original",
      concurrency: 3,
      sponsorblock: true,
      cookies_browser: null,
      cookies_file: null,
      proxy: null,
      rate_limit: null,
    },
    organize: {
      auto_organize: true,
      auto_accept: 0.85,
      ask_below: 0.55,
      embed_covers: true,
      save_cover_file: true,
      artist_image: true,
      embed_artist_image: false,
      cover_art_archive: true,
      cover_min_size: 500,
      cover_max_size: 1200,
      use_lastfm: true,
      use_fingerprint: true,
      contact_email: "",
    },
    tools: {
      ffmpeg_path: null,
      js_runtime: null,
      js_runtime_path: null,
      fpcalc_path: null,
      ytdlp_channel: "stable",
      ytdlp_last_check: null,
    },
    appearance: { theme: "system", accent: "brand", sidebar_collapsed: false },
    ...overrides,
  }
}

export const PRESETS: Preset[] = [
  {
    id: "original",
    name: "Оригинал",
    options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    builtin: true,
  },
  {
    id: "mp3-320",
    name: "MP3 320",
    options: { format: "mp3", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    builtin: true,
  },
  {
    id: "m4a",
    name: "M4A для Apple",
    options: { format: "m4a", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    builtin: true,
  },
]

export function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    release_id: "r1",
    title: "Album",
    artist: "Band",
    date: "2001-05-01",
    year: 2001,
    original_year: null,
    country: "GB",
    status: "Official",
    albumtype: "album",
    label: null,
    catalognumber: null,
    track_count: 10,
    disc_count: 1,
    score: 0.93,
    breakdown: {},
    cover_url: null,
    musicbrainz_url: "https://musicbrainz.org/release/r1",
    tracks: [],
    mapping: [],
    ...overrides,
  }
}

export function makePrediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    status: "auto",
    match: makeCandidate(),
    alternatives: [],
    cover_url: null,
    tracks: [
      {
        entry_id: "e1",
        target_relative: "Band\\Album (2001)\\01 - Song.opus",
        title: "Song",
        artist: "Band",
        album: "Album",
        albumartist: "Band",
        year: 2001,
        tracknumber: 1,
      },
    ],
    ...overrides,
  }
}

export function makeSearchItem(overrides: Partial<SearchItem> = {}): SearchItem {
  return {
    kind: "song",
    url: "https://music.youtube.com/watch?v=s1",
    title: "Song",
    artist: "Band",
    album: "Album",
    year: 2001,
    duration: 215,
    thumbnail: null,
    source: "ytmusic_songs",
    ...overrides,
  }
}

export function makeHistoryItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    item_id: "i1",
    job_id: "j1",
    title: "Song",
    artist: "Band",
    album: "Album",
    source_url: "https://youtu.be/x",
    path: "C:\\Music\\Band\\Album (2001)\\01 - Song.opus",
    downloaded_at: "2026-10-10T12:00:00",
    exists: true,
    ...overrides,
  }
}

export function makeGroupFile(overrides: Partial<GroupFile> = {}): GroupFile {
  return {
    path: "C:\\Music\\_inbox\\Band - Song.opus",
    name: "Band - Song.opus",
    title: "Song",
    artist: "Band",
    album: null,
    tracknumber: null,
    duration: 215,
    has_art: true,
    ...overrides,
  }
}

export function makeTrackRef(overrides: Partial<TrackRef> = {}): TrackRef {
  return { position: 1, disc: 1, title: "Song", length: 214, artist: "Band", ...overrides }
}

export function makeGroup(overrides: Partial<Group> = {}): Group {
  const mapping = [{ file_index: 0, track_index: 0, duration_diff: 1 }]
  return {
    group_id: "g1",
    status: "ask",
    reason: null,
    title: "Band - Album",
    source_dir: "C:\\Music\\_inbox",
    files: [makeGroupFile()],
    alternatives: [
      makeCandidate({ release_id: "r1", title: "Album", score: 0.72, tracks: [makeTrackRef()], mapping }),
      makeCandidate({ release_id: "r2", title: "Album (Deluxe)", score: 0.64, tracks: [makeTrackRef()], mapping }),
    ],
    match: null,
    plan: null,
    applicable: false,
    applied: false,
    job_id: "j1",
    ...overrides,
  }
}

export function makeInboxFile(overrides: Partial<InboxFile> = {}): InboxFile {
  return {
    path: "C:\\Music\\_inbox\\Band - Song.opus",
    relative: "Band - Song.opus",
    name: "Band - Song.opus",
    title: "Song",
    artist: "Band",
    album: null,
    duration: 215,
    size: 3_400_000,
    has_art: true,
    modified: "2026-10-10T12:00:00",
    job_id: "j1",
    source_url: "https://www.youtube.com/watch?v=x",
    note: "релиз не найден",
    pending_decision: null,
    ...overrides,
  }
}

export function makeTrackPlan(overrides: Partial<TrackPlan> = {}): TrackPlan {
  return {
    source: "C:\\Old\\Band - Song.mp3",
    target: "C:\\Music\\Band\\Album (2001)\\01 - Song.mp3",
    target_relative: "Band\\Album (2001)\\01 - Song.mp3",
    moves: true,
    changes: [{ field: "album", old: null, new: "Album" }],
    new_art: true,
    ...overrides,
  }
}

export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    cover_url: null,
    cover_source: null,
    target_dir: "Band\\Album (2001)",
    tracks: [makeTrackPlan()],
    files_moved: 1,
    tags_changed: 1,
    ...overrides,
  }
}

export function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    id: "run1",
    root: "C:\\Old",
    mode: "normal",
    state: "analyzing",
    error: null,
    created_at: "2026-10-10T12:00:00",
    stage: "scan",
    current: 0,
    total: null,
    problems: [],
    summary: {},
    groups: [],
    unreadable: [],
    journals: [],
    ...overrides,
  }
}

export function makeJournal(overrides: Partial<Journal> = {}): Journal {
  return {
    name: "run-20261010-120000.jsonl",
    created_at: "2026-10-10T12:00:00",
    source: "manual",
    title: "Old",
    job_id: null,
    root: "C:\\Music",
    counts: { groups: 1, files_moved: 3, files_tagged: 3, covers_embedded: 1, covers_written: 0, missing: 0 },
    undone_at: null,
    ...overrides,
  }
}

export function makeRuntime(overrides: Partial<RuntimeInfo> = {}): RuntimeInfo {
  return {
    version: "2026.09.20",
    ejs_version: "0.3.0",
    channel: "stable",
    installed: null,
    pending_restart: false,
    last_check: null,
    ...overrides,
  }
}

export function makeToolStatus(overrides: Partial<ToolStatus> = {}): ToolStatus {
  return {
    name: "ffmpeg",
    found: true,
    path: "C:\\Tools\\ffmpeg.exe",
    version: "7.1",
    source: "path",
    detail: null,
    installable: true,
    ...overrides,
  }
}

export function makeTools(overrides: Partial<Tools> = {}): Tools {
  return {
    tools: [
      makeToolStatus(),
      makeToolStatus({ name: "js_runtime", path: "C:\\Tools\\deno.exe", version: "2.5.0", detail: "deno" }),
      makeToolStatus({ name: "fpcalc", found: false, path: null, version: null, source: null }),
    ],
    installing: [],
    ytdlp: makeRuntime(),
    ...overrides,
  }
}

export function makeHealth(overrides: Partial<Health> = {}): Health {
  return { version: "0.1.0", pid: 100, ytdlp: makeRuntime(), ...overrides }
}
