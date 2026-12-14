/** Ссылки во вводе: поиск в тексте, известные сайты без схемы, определение источника. */

import { t } from "@/i18n"

export type Source = "youtube" | "ytmusic" | "soundcloud" | "bandcamp" | "vk" | "yandex" | "other"

/** Метки источников; русские переводятся при обращении, чтобы подхватывать смену языка. */
export const SOURCE_LABELS: Record<Source, string> = {
  youtube: "YouTube",
  ytmusic: "YouTube Music",
  soundcloud: "SoundCloud",
  bandcamp: "Bandcamp",
  vk: "VK",
  get yandex() {
    return t("Яндекс Музыка")
  },
  get other() {
    return t("Другой сайт")
  },
}

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi
const BARE_PATTERN =
  /^(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be|soundcloud\.com|[a-z0-9-]+\.bandcamp\.com)\/\S*$/i
const TAIL = /[),.;:!?\]]+$/
const HEAD = /^[([]+/

function normalize(raw: string): string | null {
  try {
    const url = new URL(raw.replace(TAIL, ""))
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

/** Все ссылки из текста по порядку, без повторов. Известные сайты понимаются и без https://. */
export function extractUrls(text: string): string[] {
  const found = new Set<string>()
  for (const token of text.split(/\s+/)) {
    if (!token) continue
    const explicit = token.match(URL_PATTERN)
    if (explicit) {
      for (const raw of explicit) {
        const url = normalize(raw)
        if (url) found.add(url)
      }
      continue
    }
    const bare = token.replace(HEAD, "").replace(TAIL, "")
    if (BARE_PATTERN.test(bare)) {
      const url = normalize(`https://${bare}`)
      if (url) found.add(url)
    }
  }
  return [...found]
}

export type ParsedInput = { kind: "empty" } | { kind: "urls"; urls: string[] } | { kind: "search"; query: string }

/** Что ввёл пользователь: ссылки (превью) или запрос (поиск). */
export function parseInput(text: string): ParsedInput {
  const trimmed = text.trim()
  if (!trimmed) return { kind: "empty" }
  const urls = extractUrls(trimmed)
  return urls.length ? { kind: "urls", urls } : { kind: "search", query: trimmed.replace(/\s+/g, " ") }
}

function isHost(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`)
}

export function sourceOf(url: string): Source {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return "other"
  }
  if (host === "music.youtube.com") return "ytmusic"
  if (isHost(host, "youtube.com") || host === "youtu.be" || isHost(host, "youtube-nocookie.com")) return "youtube"
  if (isHost(host, "soundcloud.com")) return "soundcloud"
  if (isHost(host, "bandcamp.com")) return "bandcamp"
  if (isHost(host, "vk.com") || isHost(host, "vk.ru")) return "vk"
  if (host === "music.yandex.ru" || host === "music.yandex.com") return "yandex"
  return "other"
}

/** Ссылка для показа: без схемы и www. */
export function displayUrl(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.host.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`
  } catch {
    return url
  }
}
