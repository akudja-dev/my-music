import type { DecisionSummary, Job, JobItem } from "@/api/types"

export function makeItem(overrides: Partial<JobItem> = {}): JobItem {
  return {
    id: "i1",
    job_id: "j1",
    idx: 0,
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
