import type { Candidate, GroupFile, InboxFile, TrackRef } from "@/api/organize"
import type { StatusTone } from "@/components/common/StatusBadge"
import { t } from "@/i18n"
import { getLocale } from "@/i18n/locale"
import { DISCS, TRACKS, countLabel, formatDuration } from "@/lib/format"
import { releaseYear } from "@/lib/release"

/** Допуск music-tidy на расхождение длительностей файла и трека релиза, секунды. */
export const DURATION_TOLERANCE = 7

export interface Thresholds {
  autoAccept: number
  askBelow: number
}

/** Пороги по умолчанию из настроек организации. */
export const DEFAULT_THRESHOLDS: Thresholds = { autoAccept: 0.85, askBelow: 0.55 }

export type ScoreTone = Extract<StatusTone, "success" | "warning" | "destructive">

/** Цвет скора: от auto_accept надёжно, от ask_below спорно, ниже слабо. */
export function scoreTone(score: number, thresholds: Thresholds = DEFAULT_THRESHOLDS): ScoreTone {
  if (score >= thresholds.autoAccept) return "success"
  if (score >= thresholds.askBelow) return "warning"
  return "destructive"
}

const BREAKDOWN: Record<string, string> = {
  count: "Число треков",
  titles: "Названия треков",
  artist: "Исполнитель",
  duration: "Длительности",
  album: "Название альбома",
  coverage: "Покрытие отпечатками",
  acoustid: "Отпечаток AcoustID",
  various: "Сборник",
  bonus: "Поправка",
}

/** Подпись части скора на языке интерфейса; незнакомая часть показывается как есть. */
function breakdownLabel(key: string): string {
  return key in BREAKDOWN ? t(BREAKDOWN[key]) : key
}

/** Поправки прибавляются к скору, а не оценивают совпадение. */
const SIGNED = new Set(["bonus", "various"])

export interface BreakdownRow {
  key: string
  label: string
  value: number
  signed: boolean
}

/** Части скора в постоянном порядке; нулевые поправки скрыты, незнакомые части в конце. */
export function breakdownRows(breakdown: Record<string, number>): BreakdownRow[] {
  const known = Object.keys(BREAKDOWN).filter((key) => key in breakdown)
  const unknown = Object.keys(breakdown)
    .filter((key) => !(key in BREAKDOWN))
    .sort()
  return [...known, ...unknown]
    .map((key) => ({ key, label: breakdownLabel(key), value: breakdown[key], signed: SIGNED.has(key) }))
    .filter((row) => !(row.signed && row.value === 0))
}

/** Поправка в процентных пунктах со знаком: 0.05 -> «+5%», -0.1 -> «-10%». */
export function formatSigned(value: number): string {
  const points = Math.round(Math.abs(value) * 100)
  if (points === 0) return "0%"
  return `${value > 0 ? "+" : "-"}${points}%`
}

const ALBUM_TYPES: Record<string, string> = {
  album: "Альбом",
  single: "Сингл",
  ep: "EP",
  compilation: "Сборник",
  soundtrack: "Саундтрек",
  live: "Концерт",
  broadcast: "Трансляция",
  other: "Другое",
}

const RELEASE_STATUS: Record<string, string> = {
  official: "Официальный",
  promotion: "Промо",
  bootleg: "Бутлег",
  "pseudo-release": "Псевдорелиз",
}

function translate(names: Record<string, string>, value: string | null): string | null {
  if (!value) return null
  const key = value.toLowerCase()
  return key in names ? t(names[key]) : value
}

/** Факты о релизе для карточки кандидата: год, страна, тип, статус, треки, диски. */
export function candidateFacts(candidate: Candidate): string[] {
  return [
    releaseYear(candidate),
    candidate.country,
    translate(ALBUM_TYPES, candidate.albumtype),
    translate(RELEASE_STATUS, candidate.status),
    candidate.track_count ? countLabel(candidate.track_count, TRACKS) : null,
    candidate.disc_count > 1 ? countLabel(candidate.disc_count, DISCS) : null,
  ].filter((fact): fact is string => Boolean(fact))
}

/** Номер трека релиза: «7», на многодисковом релизе «2-7». */
export function trackNumber(track: TrackRef): string {
  return track.disc > 1 ? `${track.disc}-${track.position}` : String(track.position)
}

const DIFF_FORMAT = {
  ru: new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }),
}

/** Разница длительностей файла и трека: «+1,5 с», «-12 с». */
export function formatDiff(seconds: number): string {
  const sign = seconds > 0 ? "+" : seconds < 0 ? "-" : ""
  const format = getLocale() === "en" ? DIFF_FORMAT.en : DIFF_FORMAT.ru
  const unit = getLocale() === "en" ? "\u00a0s" : "\u00a0с"
  return `${sign}${format.format(Math.abs(seconds))}${unit}`
}

export interface MappingRow {
  file: GroupFile
  track: TrackRef | null
  /** Длительность файла минус длительность трека, секунды; null, если сравнить не с чем. */
  diff: number | null
  /** Расхождение больше допуска music-tidy. */
  far: boolean
}

/** Сопоставление файлов группы с треками кандидата: пары, расхождения, треки без файла. */
export function mapFiles(files: GroupFile[], candidate: Candidate): { rows: MappingRow[]; missing: TrackRef[] } {
  const pairs = new Map(candidate.mapping.map((pair) => [pair.file_index, pair]))
  const used = new Set<number>()
  const rows = files.map((file, index) => {
    const pair = pairs.get(index)
    const track = pair ? (candidate.tracks[pair.track_index] ?? null) : null
    if (pair && track) used.add(pair.track_index)
    const diff = pair && track ? pair.duration_diff : null
    return { file, track, diff, far: diff !== null && Math.abs(diff) > DURATION_TOLERANCE }
  })
  return { rows, missing: candidate.tracks.filter((_, index) => !used.has(index)) }
}

/** Длительность файла: 0 у бэкенда значит, что она не прочиталась, тогда «-:--». */
export function fileDuration(seconds: number): string {
  return formatDuration(seconds || null)
}

/** Текущие теги файла одной строкой или «Без тегов». */
export function fileTags(file: Pick<GroupFile, "artist" | "title" | "album">): string {
  return [file.artist, file.title, file.album].filter(Boolean).join(" · ") || t("Без тегов")
}

/** Название файла входящих: тег, а без него имя файла. */
export function inboxTitle(file: InboxFile): string {
  return file.title?.trim() || file.name
}

/** «Принять как есть» строит путь по исполнителю и названию: без них нельзя. */
export function canAcceptAsIs(file: InboxFile): boolean {
  return Boolean(file.title?.trim() && file.artist?.trim())
}

/** Поиск во входящих по тегам и имени файла без учёта регистра. */
export function inboxMatches(file: InboxFile, query: string): boolean {
  return inboxMatchesNeedle(file, inboxNeedle(query))
}

/** Запрос приводится к нижнему регистру один раз, а не для каждого файла списка. */
export function inboxNeedle(query: string): string {
  return query.trim().toLocaleLowerCase("ru")
}

/** То же сравнение с уже подготовленным запросом: для фильтрации длинного списка. */
export function inboxMatchesNeedle(file: InboxFile, needle: string): boolean {
  if (!needle) return true
  return [file.title, file.artist, file.album, file.name]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("ru")
    .includes(needle)
}

/** Домен источника для подписи: «youtube.com», «soundcloud.com». */
export function sourceHost(url: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return null
  }
}

const MBID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

/** ID релиза MusicBrainz из UUID или ссылки на релиз; ссылка на исполнителя или запись не подходит. */
export function parseReleaseId(text: string): string | null {
  const value = text.trim()
  const found = MBID.exec(value)
  if (!found) return null
  const id = found[0].toLowerCase()
  if (value.includes("/") && !value.toLowerCase().includes(`/release/${id}`)) return null
  return id
}
