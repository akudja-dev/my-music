import { CircleAlert, CircleCheck, CircleHelp, CircleMinus, type LucideIcon } from "lucide-react"
import type { CollectionStatus } from "@/api/collection"
import type { SettingsPatch } from "@/api/queries"
import type { ExampleKind, KeyState, SecretName, TemplateName, TemplateSet, ToolName } from "@/api/settings"
import type { Settings } from "@/api/types"
import type { StatusTone } from "@/components/common/StatusBadge"
import { t } from "@/i18n"
import { type PluralForms, TRACKS, countLabel, formatRelative } from "@/lib/format"

export const TOOL_LABELS: Record<ToolName, string> = { ffmpeg: "ffmpeg", js_runtime: "JS-рантайм", fpcalc: "fpcalc" }

export function toolLabel(name: string): string {
  return name in TOOL_LABELS ? t(TOOL_LABELS[name as ToolName]) : name
}

export const TOOL_PURPOSES: Record<ToolName, string> = {
  get ffmpeg() {
    return t("Перекодирование в MP3 и M4A, встраивание обложек, нарезка по главам")
  },
  get js_runtime() {
    return t("Нужен yt-dlp, чтобы получать потоки YouTube")
  },
  get fpcalc() {
    return t("Отпечатки звука для опознания через AcoustID")
  },
}

const SOURCES: Record<string, string> = {
  settings: "путь из настроек",
  tools: "установлен приложением",
  path: "найден в PATH",
  "music-files-app": "из папки music-tidy",
}

/** Откуда взята программа, словами. */
export function toolSource(source: string | null): string | null {
  return source ? (source in SOURCES ? t(SOURCES[source]) : source) : null
}

/** Свой путь к программе в настройках; null возвращает обычный поиск. */
export function toolPathPatch(name: ToolName, path: string | null): SettingsPatch {
  switch (name) {
    case "ffmpeg":
      return { tools: { ffmpeg_path: path } }
    case "js_runtime":
      return { tools: { js_runtime_path: path } }
    case "fpcalc":
      return { tools: { fpcalc_path: path } }
  }
}

export interface KeyStateView {
  label: string
  tone: StatusTone
  icon: LucideIcon
}

const KEY_STATES: Record<KeyState, KeyStateView> = {
  ok: { label: "Ключ работает", tone: "success", icon: CircleCheck },
  invalid: { label: "Ключ не принят", tone: "destructive", icon: CircleAlert },
  missing: { label: "Ключ не задан", tone: "muted", icon: CircleMinus },
  error: { label: "Не удалось проверить", tone: "warning", icon: CircleHelp },
}

export function keyStateView(state: KeyState): KeyStateView {
  return { ...KEY_STATES[state], label: t(KEY_STATES[state].label) }
}

export const SECRET_LABELS: Record<SecretName, string> = {
  lastfm_api_key: "Last.fm API key",
  acoustid_api_key: "AcoustID API key",
}

export const SECRET_PURPOSES: Record<SecretName, string> = {
  get lastfm_api_key() {
    return t("Жанры исполнителей и альбомов")
  },
  get acoustid_api_key() {
    return t("Опознание по звуку, когда тегов нет или они неверные")
  },
}

export const SECRET_LINKS: Record<SecretName, string> = {
  lastfm_api_key: "https://www.last.fm/api/account/create",
  acoustid_api_key: "https://acoustid.org/new-application",
}

/** Имя ключа в ответе проверки. */
export const VERIFY_FIELDS: Record<SecretName, "lastfm" | "acoustid"> = {
  lastfm_api_key: "lastfm",
  acoustid_api_key: "acoustid",
}

export type Browser = NonNullable<Settings["download"]["cookies_browser"]>

export const BROWSERS: readonly { value: Browser; label: string }[] = [
  { value: "firefox", label: "Firefox" },
  { value: "chrome", label: "Chrome" },
  { value: "edge", label: "Edge" },
  { value: "brave", label: "Brave" },
  { value: "opera", label: "Opera" },
  { value: "vivaldi", label: "Vivaldi" },
  { value: "chromium", label: "Chromium" },
]

/** Ограничение скорости в синтаксисе yt-dlp: число и необязательная приставка K, M или G. */
export function isRateLimit(text: string): boolean {
  return /^\d+(\.\d+)?[KMG]?$/i.test(text.trim())
}

/** Прокси со схемой: http, https или socks. */
export function isProxy(text: string): boolean {
  return /^(https?|socks4a?|socks5h?):\/\/\S+$/i.test(text.trim())
}

export function isEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim())
}

const FORBIDDEN = /[\\/:*?"<>|]/

/** Ошибка в имени папки входящих или null. */
export function inboxNameError(text: string): string | null {
  const value = text.trim()
  if (!value) return t("Имя папки не может быть пустым")
  if (FORBIDDEN.test(value)) return t('Без символов \\ / : * ? " < > |')
  if (value.endsWith(".")) return t("Имя не может кончаться точкой")
  return null
}

/** Полный путь: диск (D:\Music) или сетевая папка (\\сервер\папка). */
const ABSOLUTE = /^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+)/i

/** Ошибка в пути медиатеки или null. Пустой путь отключает медиатеку. */
export function collectionPathError(text: string): string | null {
  const value = text.trim()
  if (!value || ABSOLUTE.test(value)) return null
  return t("Нужен полный путь: D:\\Music или \\\\сервер\\папка")
}

/** Строка о состоянии индекса медиатеки под её путём. */
export function collectionStatusText(status: CollectionStatus): { text: string; tone: "muted" | "warning" } {
  if (status.state === "unavailable") return { text: status.message || t("Медиатека не отвечает"), tone: "warning" }
  if (status.state === "scanning") {
    const read = status.total
      ? t("Читаю медиатеку: {done} из {total}", { done: status.progress ?? 0, total: status.total })
      : t("Читаю медиатеку")
    return { text: read, tone: "muted" }
  }
  if (status.state === "ready") {
    const tracks = countLabel(status.tracks, TRACKS)
    const text = status.scanned_at
      ? t("В медиатеке {tracks}, проверено {when}", { tracks, when: formatRelative(status.scanned_at) })
      : t("В медиатеке {tracks}", { tracks })
    return { text, tone: "muted" }
  }
  return { text: "", tone: "muted" }
}

export const TEMPLATE_ROWS: readonly { name: TemplateName; label: string; hint: string }[] = [
  {
    name: "album_dir",
    get label() {
      return t("Папка альбома")
    },
    get hint() {
      return t("Куда попадает альбом")
    },
  },
  {
    name: "track_file",
    get label() {
      return t("Файл трека")
    },
    get hint() {
      return t("Имя файла в альбоме")
    },
  },
  {
    name: "multidisc_file",
    get label() {
      return t("Файл в многодисковом")
    },
    get hint() {
      return t("Когда у альбома несколько дисков")
    },
  },
  {
    name: "compilation_dir",
    get label() {
      return t("Папка сборника")
    },
    get hint() {
      return t("Альбом разных исполнителей")
    },
  },
  {
    name: "loose_dir",
    get label() {
      return t("Папка синглов")
    },
    get hint() {
      return t("Треки без альбома")
    },
  },
  {
    name: "loose_file",
    get label() {
      return t("Файл сингла")
    },
    get hint() {
      return t("Имя трека без альбома")
    },
  },
]

/** Чипы полей: щелчок вставляет поле в шаблон под курсором. */
export const TEMPLATE_FIELDS: readonly { token: string; label: string }[] = [
  { token: "{albumartist}", get label() { return t("Исполнитель альбома") } },
  { token: "{artist}", get label() { return t("Исполнитель трека") } },
  { token: "{album}", get label() { return t("Альбом") } },
  { token: "{title}", get label() { return t("Название трека") } },
  { token: "{year}", get label() { return t("Год") } },
  { token: "{track:02d}", get label() { return t("Номер трека, две цифры") } },
  { token: "{disc}", get label() { return t("Номер диска") } },
  { token: "{genre}", get label() { return t("Жанр") } },
  { token: "{label}", get label() { return t("Лейбл") } },
  { token: "{country}", get label() { return t("Страна релиза") } },
]

/** Шаблоны по умолчанию, как в LibrarySettings бэкенда. */
export const DEFAULT_TEMPLATES: TemplateSet = {
  album_dir: "{albumartist}/{album} ({year})",
  compilation_dir: "Various Artists/{album} ({year})",
  track_file: "{track:02d} - {title}",
  multidisc_file: "{disc}-{track:02d} - {title}",
  loose_dir: "{albumartist}/Singles",
  loose_file: "{artist} - {title}",
}

export const EXAMPLE_LABELS: Record<ExampleKind, string> = {
  get album() {
    return t("Альбом")
  },
  get multidisc() {
    return t("Многодисковый альбом")
  },
  get compilation() {
    return t("Сборник")
  },
  get loose() {
    return t("Трек без альбома")
  },
}

/** Шесть шаблонов из настроек библиотеки. */
export function templatesOf(library: TemplateSet): TemplateSet {
  return {
    album_dir: library.album_dir,
    compilation_dir: library.compilation_dir,
    track_file: library.track_file,
    multidisc_file: library.multidisc_file,
    loose_dir: library.loose_dir,
    loose_file: library.loose_file,
  }
}

export function sameTemplates(a: TemplateSet, b: TemplateSet): boolean {
  return TEMPLATE_ROWS.every(({ name }) => a[name] === b[name])
}

/** Вставляет текст на место выделения; возвращает новый текст и позицию курсора после вставки. */
export function insertAt(text: string, insertion: string, start: number, end: number): { text: string; caret: number } {
  const from = Math.max(0, Math.min(start, text.length))
  const to = Math.max(from, Math.min(end, text.length))
  return { text: text.slice(0, from) + insertion + text.slice(to), caret: from + insertion.length }
}

export const CHOICES: PluralForms = ["решение", "решения", "решений"]
export const MIN_COVER_SIZES = [300, 500, 600, 800, 1000] as const
export const MAX_COVER_SIZES = [800, 1000, 1200, 1500, 2000, 3000] as const
export const CONCURRENCY = [1, 2, 3, 4, 5, 6] as const

/** Выбранный вариант в группе переключателей настроек. */
export const TOGGLE = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
