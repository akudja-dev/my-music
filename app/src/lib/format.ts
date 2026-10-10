/** Форматирование чисел, длительностей, размеров и дат по-русски. */

const BYTE_UNITS = ["Б", "КБ", "МБ", "ГБ", "ТБ"] as const
const NBSP = "\u00a0"

/** 245 -> "4:05", 3725 -> "1:02:05"; пустое значение -> "-:--". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "-:--"
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = String(total % 60).padStart(2, "0")
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`
}

/** 1536 -> "1,5 КБ" с неразрывным пробелом; до 100 единиц одна цифра после запятой. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return "-"
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024
    unit += 1
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1
  const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: digits }).format(value)
  return `${number}${NBSP}${BYTE_UNITS[unit]}`
}

export function formatSpeed(bytesPerSecond: number | null | undefined): string {
  if (bytesPerSecond == null || !Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return ""
  return `${formatBytes(bytesPerSecond)}/с`
}

/** Доля 0..1 в проценты: 0.426 -> "43%". */
export function formatPercent(value: number): string {
  return `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`
}

export type PluralForms = readonly [one: string, few: string, many: string]

export const TRACKS: PluralForms = ["трек", "трека", "треков"]
export const FILES: PluralForms = ["файл", "файла", "файлов"]
export const JOBS: PluralForms = ["задание", "задания", "заданий"]
export const GROUPS: PluralForms = ["группа", "группы", "групп"]
export const CHAPTERS: PluralForms = ["глава", "главы", "глав"]
export const DISCS: PluralForms = ["диск", "диска", "дисков"]

/** Форма слова для числа: 1 трек, 2 трека, 5 треков, 11 треков, 21 трек. */
export function plural(count: number, forms: PluralForms): string {
  const n = Math.abs(Math.trunc(count))
  const lastTwo = n % 100
  const last = n % 10
  if (lastTwo >= 11 && lastTwo <= 14) return forms[2]
  if (last === 1) return forms[0]
  if (last >= 2 && last <= 4) return forms[1]
  return forms[2]
}

export function countLabel(count: number, forms: PluralForms): string {
  return `${count} ${plural(count, forms)}`
}

/** Первая буква заглавная: заметки бэкенда приходят строчными. */
export function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("ru") + text.slice(1) : text
}

const timeFormat = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" })

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

/** Дата без времени: «10 окт.» в этом году, с годом для прошлых лет. */
export function formatDate(date: Date, now: Date = new Date()): string {
  const options: Intl.DateTimeFormatOptions =
    date.getFullYear() === now.getFullYear()
      ? { day: "numeric", month: "short" }
      : { day: "numeric", month: "short", year: "numeric" }
  return new Intl.DateTimeFormat("ru-RU", options).format(date)
}

/** «только что», «15 мин назад», «3 ч назад», «сегодня, 08:30», «вчера, 20:15», дата. */
export function formatRelative(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return ""
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const seconds = Math.round((now.getTime() - date.getTime()) / 1000)
  if (seconds < 45) return "только что"
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} мин назад`
  if (sameDay(date, now)) {
    return seconds < 6 * 3600 ? `${Math.floor(seconds / 3600)} ч назад` : `сегодня, ${timeFormat.format(date)}`
  }
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (sameDay(date, yesterday)) return `вчера, ${timeFormat.format(date)}`
  return formatDate(date, now)
}
