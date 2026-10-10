import { describe, expect, it } from "vitest"
import type { DownloadOptions } from "@/api/downloads"
import { makeFormat } from "@/test/fixtures"
import { bestFormat, codecOf, describeOutcome, downloadSteps, streamLabel } from "./outcome"

function options(format: DownloadOptions["format"], mp3Quality: DownloadOptions["mp3_quality"] = "320"): DownloadOptions {
  return { format, mp3_quality: mp3Quality, sponsorblock: true, split_chapters: false }
}

describe("codecOf и streamLabel", () => {
  it("распознаёт кодеки yt-dlp", () => {
    expect(codecOf(makeFormat({ acodec: "opus" })).label).toBe("Opus")
    expect(codecOf(makeFormat({ acodec: "mp4a.40.2" })).label).toBe("AAC")
    expect(codecOf(makeFormat({ acodec: null, ext: "webm" })).label).toBe("WEBM")
  })
  it("битрейт округляется, без потока подпись общая", () => {
    expect(streamLabel(makeFormat({ abr: 129.48 }))).toBe("Opus 129 kbps")
    expect(streamLabel(null)).toBe("исходного потока")
  })
  it("лучший поток первый в списке бэкенда", () => {
    expect(bestFormat([makeFormat({ format_id: "251" }), makeFormat({ format_id: "140" })])?.format_id).toBe("251")
    expect(bestFormat([])).toBeNull()
  })
})

describe("describeOutcome", () => {
  const opus = makeFormat()

  it("оригинал без перекодирования", () => {
    expect(describeOutcome(options("original"), opus)).toEqual({
      text: "Opus 160 kbps, без перекодирования",
      reencode: false,
    })
  })
  it("оригинал без сведений о потоках", () => {
    expect(describeOutcome(options("original"), null).text).toBe("Лучший аудиопоток без перекодирования")
  })
  it("MP3 из Opus предупреждает о качестве", () => {
    expect(describeOutcome(options("mp3"), opus)).toEqual({
      text: "MP3 320 kbps, перекодирование из Opus 160 kbps, качество не вырастет",
      reencode: true,
    })
  })
  it("MP3 V0", () => {
    expect(describeOutcome(options("mp3", "v0"), opus).text).toBe(
      "MP3 V0, перекодирование из Opus 160 kbps, качество не вырастет",
    )
  })
  it("родной AAC в M4A не перекодируется", () => {
    const aac = makeFormat({ acodec: "mp4a.40.2", abr: 128, ext: "m4a" })
    expect(describeOutcome(options("m4a"), aac).text).toBe("AAC 128 kbps, без перекодирования")
  })
  it("Opus из AAC", () => {
    const aac = makeFormat({ acodec: "mp4a.40.2", abr: 128 })
    expect(describeOutcome(options("opus"), aac).text).toBe(
      "Opus 160 kbps, перекодирование из AAC 128 kbps, качество не вырастет",
    )
  })
  it("FLAC", () => {
    expect(describeOutcome(options("flac"), opus).text).toBe(
      "FLAC без потерь, перекодирование из Opus 160 kbps, качество не вырастет",
    )
  })
})

describe("downloadSteps", () => {
  it("с автоорганизацией и дополнительным шагом", () => {
    expect(downloadSteps("Opus 160 kbps, без перекодирования", true, ["разбивка на 5 треков по главам"])).toEqual([
      "Opus 160 kbps, без перекодирования",
      "разбивка на 5 треков по главам",
      "Входящие",
      "автоорганизация",
    ])
  })
  it("без автоорганизации файл остаётся во входящих", () => {
    expect(downloadSteps("MP3 320 kbps", false)).toEqual(["MP3 320 kbps", "Входящие"])
  })
})
