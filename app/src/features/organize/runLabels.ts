import { Check, CircleAlert, CircleCheck, CircleHelp, CircleMinus, CircleSlash, type LucideIcon, UserCheck } from "lucide-react"
import type { Group } from "@/api/organize"
import type { StatusTone } from "@/components/common/StatusBadge"
import { t } from "@/i18n"

export interface GroupStatusView {
  label: string
  tone: StatusTone
  icon: LucideIcon
}

const GROUP_STATUS: Record<string, GroupStatusView> = {
  auto: { label: "Надёжно", tone: "success", icon: CircleCheck },
  chosen: { label: "Выбрано", tone: "primary", icon: Check },
  accepted: { label: "Как есть", tone: "info", icon: UserCheck },
  ask: { label: "Спорно", tone: "warning", icon: CircleHelp },
  unsorted: { label: "Не опознано", tone: "muted", icon: CircleMinus },
  skipped: { label: "Пропущено", tone: "muted", icon: CircleSlash },
  error: { label: "Ошибка", tone: "destructive", icon: CircleAlert },
}

/** Статусы групп в порядке сводки и фильтров. */
export const GROUP_STATUS_ORDER = ["auto", "chosen", "accepted", "ask", "unsorted", "skipped", "error"] as const

export function groupStatus(status: string): GroupStatusView {
  const view = GROUP_STATUS[status]
  return view ? { ...view, label: t(view.label, undefined, "status") } : { label: status, tone: "muted", icon: CircleMinus }
}

/** Отмечены сразу: опознанное надёжно, выбранное пользователем и принятое как есть. */
const PRESELECTED = new Set(["auto", "chosen", "accepted"])

/** Есть что записать на диск, и это ещё не записано. */
export function selectable(group: Group): boolean {
  return group.applicable && !group.applied
}

export function preselected(group: Group): boolean {
  return selectable(group) && PRESELECTED.has(group.status)
}

export interface SelectionTotals {
  groups: number
  files: number
  moved: number
  tagged: number
  covers: number
}

/** Итог выбранного для панели применения. */
export function selectionTotals(groups: Group[], isSelected: (group: Group) => boolean): SelectionTotals {
  const totals = { groups: 0, files: 0, moved: 0, tagged: 0, covers: 0 }
  for (const group of groups) {
    if (!group.plan || !selectable(group) || !isSelected(group)) continue
    totals.groups += 1
    totals.files += group.plan.tracks.length
    totals.moved += group.plan.files_moved
    totals.tagged += group.plan.tags_changed
    totals.covers += group.plan.tracks.filter((track) => track.new_art).length
  }
  return totals
}

/** Группа подходит под фильтр по статусу и поиск по названию или папке. */
export function groupMatches(group: Group, status: string | null, query: string): boolean {
  if (status && group.status !== status) return false
  const needle = query.trim().toLocaleLowerCase("ru")
  return !needle || `${group.title} ${group.source_dir}`.toLocaleLowerCase("ru").includes(needle)
}

const STAGES: Record<string, string> = {
  scan: "Чтение файлов",
  fingerprint: "Отпечатки",
  identify: "Опознание и план",
  apply: "Запись",
}

export function stageLabel(stage: string | null): string {
  return stage
    ? STAGES[stage]
      ? t(STAGES[stage], undefined, "status")
      : stage
    : t("Подготовка", undefined, "status")
}

/** Стадии разбора для режима: отпечатки отдельной стадией только в режиме «только отпечаток». */
export function runStages(mode: string): string[] {
  return mode === "fingerprint_only" ? ["scan", "fingerprint", "identify"] : ["scan", "identify"]
}

const RUN_STATES: Record<string, string> = {
  analyzing: "Идёт разбор",
  ready: "План готов",
  failed: "Разбор не удался",
  canceled: "Разбор прерван",
}

export function runStateLabel(state: string): string {
  return RUN_STATES[state] ? t(RUN_STATES[state], undefined, "status") : state
}

const MODES: Record<string, string> = {
  normal: "Обычный",
  fingerprint_only: "Только отпечаток",
  rename_only: "Только имена",
}

export function modeLabel(mode: string): string {
  return MODES[mode] ? t(MODES[mode], undefined, "status") : mode
}

function trimSlashes(path: string): string {
  return path.replace(/[\\/]+$/, "")
}

/** Путь относительно корня для показа; сам корень словами, чужой путь как есть. */
export function relativeTo(path: string, root: string): string {
  const base = trimSlashes(root)
  const lower = path.toLowerCase()
  const baseLower = base.toLowerCase()
  if (trimSlashes(lower) === baseLower) return t("корень папки", undefined, "status")
  if (lower.startsWith(`${baseLower}\\`) || lower.startsWith(`${baseLower}/`)) return path.slice(base.length + 1)
  return path
}

/** Путь внутри папки: корень библиотеки и имя «Входящих». */
export function joinPath(root: string, name: string): string {
  return `${trimSlashes(root)}\\${name}`
}

/** Относительный путь для глаз: «Pink Floyd / Animals (1977)». */
export function prettyPath(path: string): string {
  return path.split(/[\\/]+/).filter(Boolean).join(" / ")
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

const TAG_FIELDS: Record<string, string> = {
  title: "Название",
  artist: "Исполнитель",
  album: "Альбом",
  albumartist: "Исполнитель альбома",
  tracknumber: "Номер трека",
  tracktotal: "Всего треков",
  discnumber: "Диск",
  disctotal: "Всего дисков",
  date: "Дата",
  year: "Год",
  original_year: "Год оригинала",
  genre: "Жанр",
  label: "Лейбл",
  catalognumber: "Каталожный номер",
  country: "Страна",
  albumtype: "Тип релиза",
  compilation: "Сборник",
  originaldate: "Дата оригинала",
  composer: "Композитор",
  isrc: "ISRC",
  comment: "Комментарий",
  mb_recordingid: "ID записи MusicBrainz",
  mb_releaseid: "ID релиза MusicBrainz",
  mb_releasegroupid: "ID группы релизов MusicBrainz",
  mb_artistid: "ID исполнителя MusicBrainz",
  mb_albumartistid: "ID исполнителя альбома MusicBrainz",
}

export function tagFieldLabel(field: string): string {
  return TAG_FIELDS[field] ? t(TAG_FIELDS[field], undefined, "status") : field
}

/** Значение тега для «старое -> новое»: пустое так и называется. */
export function formatTagValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return t("пусто", undefined, "status")
  return String(value)
}
