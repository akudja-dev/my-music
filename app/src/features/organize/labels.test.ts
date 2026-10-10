import { describe, expect, it } from "vitest"
import { makeCandidate, makeGroupFile, makeInboxFile, makeTrackRef } from "@/test/fixtures"
import {
  breakdownRows,
  canAcceptAsIs,
  candidateFacts,
  fileDuration,
  fileTags,
  formatDiff,
  formatSigned,
  inboxMatches,
  inboxTitle,
  mapFiles,
  parseReleaseId,
  scoreTone,
  sourceHost,
  trackNumber,
} from "./labels"

describe("скор", () => {
  it("цвет по порогам настроек", () => {
    expect(scoreTone(0.9)).toBe("success")
    expect(scoreTone(0.85)).toBe("success")
    expect(scoreTone(0.6)).toBe("warning")
    expect(scoreTone(0.4)).toBe("destructive")
    expect(scoreTone(0.8, { autoAccept: 0.75, askBelow: 0.5 })).toBe("success")
  })

  it("разбивка по порядку, нулевая поправка скрыта, незнакомое в конце", () => {
    const rows = breakdownRows({ zeta: 0.2, bonus: 0, artist: 1, count: 0.5 })
    expect(rows.map((row) => row.label)).toEqual(["Число треков", "Исполнитель", "zeta"])
    expect(breakdownRows({ bonus: -0.05 })).toEqual([{ key: "bonus", label: "Поправка", value: -0.05, signed: true }])
    expect(formatSigned(-0.05)).toBe("-5%")
    expect(formatSigned(0.1)).toBe("+10%")
  })
})

describe("кандидат", () => {
  it("год с оригиналом, страна, тип, статус, треки и диски", () => {
    const candidate = makeCandidate({ year: 2011, original_year: 1977, disc_count: 2, track_count: 12 })
    expect(candidateFacts(candidate)).toEqual(["2011 (оригинал 1977)", "GB", "Альбом", "Официальный", "12 треков", "2 диска"])
    const bare = makeCandidate({ year: null, country: null, albumtype: "EP", status: null, track_count: 0 })
    expect(candidateFacts(bare)).toEqual(["EP"])
  })

  it("номер трека и разница длительностей", () => {
    expect(trackNumber(makeTrackRef({ position: 7 }))).toBe("7")
    expect(trackNumber(makeTrackRef({ position: 7, disc: 2 }))).toBe("2-7")
    expect(formatDiff(1.5)).toBe("+1,5\u00a0с")
    expect(formatDiff(-12)).toBe("-12\u00a0с")
    expect(formatDiff(0)).toBe("0\u00a0с")
  })

  it("сопоставление: пары, далёкая длительность, файл без трека, трек без файла", () => {
    const files = [makeGroupFile({ path: "a" }), makeGroupFile({ path: "b" }), makeGroupFile({ path: "c" })]
    const tracks = [
      makeTrackRef({ position: 1, title: "One" }),
      makeTrackRef({ position: 2, title: "Two" }),
      makeTrackRef({ position: 3, title: "Three" }),
    ]
    const candidate = makeCandidate({
      tracks,
      mapping: [
        { file_index: 0, track_index: 0, duration_diff: 1.5 },
        { file_index: 1, track_index: 2, duration_diff: -12 },
      ],
    })
    const { rows, missing } = mapFiles(files, candidate)
    expect(rows.map((row) => [row.track?.title ?? null, row.diff, row.far])).toEqual([
      ["One", 1.5, false],
      ["Three", -12, true],
      [null, null, false],
    ])
    expect(missing.map((track) => track.title)).toEqual(["Two"])
  })
})

describe("входящие", () => {
  it("название, теги, право принять как есть, поиск", () => {
    expect(inboxTitle(makeInboxFile({ title: null, name: "x.opus" }))).toBe("x.opus")
    expect(fileTags(makeGroupFile({ artist: "Band", title: "Song", album: "LP" }))).toBe("Band · Song · LP")
    expect(fileTags(makeGroupFile({ artist: null, title: null, album: null }))).toBe("Без тегов")
    expect(fileDuration(0)).toBe("-:--")
    expect(fileDuration(61)).toBe("1:01")
    expect(canAcceptAsIs(makeInboxFile())).toBe(true)
    expect(canAcceptAsIs(makeInboxFile({ artist: " " }))).toBe(false)
    expect(inboxMatches(makeInboxFile({ artist: "Pink Floyd" }), "  floyd ")).toBe(true)
    expect(inboxMatches(makeInboxFile({ name: "Track 01.opus", title: null }), "track")).toBe(true)
    expect(inboxMatches(makeInboxFile(), "zzz")).toBe(false)
    expect(sourceHost("https://www.youtube.com/watch?v=x")).toBe("youtube.com")
    expect(sourceHost(null)).toBeNull()
    expect(sourceHost("не ссылка")).toBeNull()
  })
})

describe("parseReleaseId", () => {
  const id = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"

  it("UUID и ссылка на релиз подходят, другие сущности и текст нет", () => {
    expect(parseReleaseId(` ${id.toUpperCase()} `)).toBe(id)
    expect(parseReleaseId(`https://musicbrainz.org/release/${id}`)).toBe(id)
    expect(parseReleaseId(`https://musicbrainz.org/artist/${id}`)).toBeNull()
    expect(parseReleaseId(`https://musicbrainz.org/recording/${id}`)).toBeNull()
    expect(parseReleaseId("Meddle")).toBeNull()
  })
})
