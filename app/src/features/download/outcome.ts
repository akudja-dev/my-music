import type { DownloadOptions, FormatInfo } from "@/api/downloads"

type Codec = "opus" | "aac" | "mp3" | "flac" | "vorbis" | "other"

const CODECS: readonly (readonly [RegExp, Codec, string])[] = [
  [/^opus/i, "opus", "Opus"],
  [/^(mp4a|aac)/i, "aac", "AAC"],
  [/^mp3/i, "mp3", "MP3"],
  [/^flac/i, "flac", "FLAC"],
  [/^vorbis/i, "vorbis", "Vorbis"],
]

/** Кодек потока yt-dlp: "opus", "mp4a.40.2" и так далее. */
export function codecOf(format: Pick<FormatInfo, "acodec" | "ext"> | null): { codec: Codec; label: string } {
  const raw = format?.acodec ?? ""
  for (const [pattern, codec, label] of CODECS) {
    if (pattern.test(raw)) return { codec, label }
  }
  return { codec: "other", label: format?.ext ? format.ext.toUpperCase() : "аудио" }
}

/** «Opus 160 kbps»; без сведений о потоке общая подпись. */
export function streamLabel(format: FormatInfo | null): string {
  if (!format) return "исходного потока"
  const { label } = codecOf(format)
  return format.abr ? `${label} ${Math.round(format.abr)} kbps` : label
}

/** Бэкенд отдаёт аудиопотоки лучшими вперёд. */
export function bestFormat(formats: readonly FormatInfo[]): FormatInfo | null {
  return formats[0] ?? null
}

const TARGETS: Record<Exclude<DownloadOptions["format"], "original">, { codec: Codec; label: (options: DownloadOptions) => string }> =
  {
    mp3: { codec: "mp3", label: (options) => (options.mp3_quality === "v0" ? "MP3 V0" : "MP3 320 kbps") },
    m4a: { codec: "aac", label: () => "AAC 256 kbps" },
    opus: { codec: "opus", label: () => "Opus 160 kbps" },
    flac: { codec: "flac", label: () => "FLAC без потерь" },
  }

export interface Outcome {
  text: string
  reencode: boolean
}

/** Что станет с аудио: «Opus 160 kbps, без перекодирования» или перекодирование с предупреждением. */
export function describeOutcome(options: DownloadOptions, source: FormatInfo | null): Outcome {
  if (options.format === "original") {
    return {
      text: source ? `${streamLabel(source)}, без перекодирования` : "Лучший аудиопоток без перекодирования",
      reencode: false,
    }
  }
  const target = TARGETS[options.format]
  if (source && codecOf(source).codec === target.codec) {
    return { text: `${streamLabel(source)}, без перекодирования`, reencode: false }
  }
  return {
    text: `${target.label(options)}, перекодирование из ${streamLabel(source)}, качество не вырастет`,
    reencode: true,
  }
}

/** Шаги для панели «Скачать»: формат, обработка, входящие, автоорганизация. */
export function downloadSteps(outcomeText: string, autoOrganize: boolean, extra: readonly string[] = []): string[] {
  return [outcomeText, ...extra, "Входящие", ...(autoOrganize ? ["автоорганизация"] : [])]
}
