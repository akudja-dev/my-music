import {
  ArrowDownToLine,
  Ban,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Clock,
  Inbox,
  LoaderCircle,
  type LucideIcon,
  OctagonAlert,
  Pause,
  Sparkles,
} from "lucide-react"
import { ACTIVE_JOB_STATES } from "@/api/cache"
import type { Job, JobItem } from "@/api/types"
import type { StatusTone } from "@/components/common/StatusBadge"

export interface StatusView {
  label: string
  tone: StatusTone
  icon: LucideIcon
  /** Идёт работа: иконка вращается. */
  spin?: boolean
}

/** Что показать у задания: загрузка, затем организация и её итог. */
export function jobStatus(job: Job): StatusView {
  const progress = job.kind === "playlist" ? `: ${job.counts.done} из ${job.counts.total}` : ""
  switch (job.state) {
    case "queued":
      return { label: "В очереди", tone: "muted", icon: Clock }
    case "paused":
      return { label: "Пауза", tone: "muted", icon: Pause }
    case "canceled":
      return { label: "Отменено", tone: "muted", icon: Ban }
    case "failed":
      return { label: "Ошибка", tone: "destructive", icon: OctagonAlert }
    case "running": {
      const downloading = job.items.some((item) => item.state === "downloading")
      const processing = job.items.some((item) => item.state === "processing")
      return processing && !downloading
        ? { label: `Обработка${progress}`, tone: "primary", icon: LoaderCircle, spin: true }
        : { label: `Загрузка${progress}`, tone: "primary", icon: ArrowDownToLine }
    }
    case "done":
    case "partial":
      return finishedStatus(job)
  }
}

function finishedStatus(job: Job): StatusView {
  const partial = job.state === "partial"
  switch (job.organize_state) {
    case "pending":
    case "running":
      return { label: "Организация", tone: "info", icon: Sparkles }
    case "needs_decision":
      return { label: "Требует решения", tone: "warning", icon: CircleHelp }
    case "in_inbox":
      return { label: "Во входящих", tone: "info", icon: Inbox }
    case "failed":
      return { label: "Ошибка организации", tone: "destructive", icon: CircleAlert }
    default:
      if (partial) {
        return {
          label: `Готово частично: ${job.counts.done} из ${job.counts.total}`,
          tone: "warning",
          icon: CircleAlert,
        }
      }
      return job.organize_state === "done"
        ? { label: "Готово", tone: "success", icon: CircleCheck }
        : { label: "Во входящих", tone: "info", icon: Inbox }
  }
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("ru") + text.slice(1) : text
}

/** Состояние трека внутри задания. */
export function itemStatus(item: JobItem): StatusView {
  switch (item.state) {
    case "queued":
      return { label: "В очереди", tone: "muted", icon: Clock }
    case "paused":
      return { label: "Пауза", tone: "muted", icon: Pause }
    case "canceled":
      return { label: "Отменено", tone: "muted", icon: Ban }
    case "failed":
      return { label: "Ошибка", tone: "destructive", icon: OctagonAlert }
    case "downloading":
      return { label: "Загрузка", tone: "primary", icon: ArrowDownToLine }
    case "processing":
      return { label: item.stage ?? "Обработка", tone: "primary", icon: LoaderCircle, spin: true }
    case "done":
      if (item.final_path) return { label: "В библиотеке", tone: "success", icon: CircleCheck }
      if (item.organize_note) return { label: capitalize(item.organize_note), tone: "info", icon: Inbox }
      return { label: "Скачано", tone: "success", icon: CircleCheck }
  }
}

export type JobAction = "pause" | "resume" | "cancel" | "retry" | "decide" | "reveal" | "remove"

/** Файл для «Показать в проводнике»: итоговый путь, иначе путь во входящих. */
export function revealTarget(job: Job): string | null {
  for (const item of job.items) {
    const path = item.final_path ?? (item.state === "done" ? item.file_path : null)
    if (path) return path
  }
  return null
}

/** Доступные действия по порядку показа. Идущее задание убрать нельзя: бэкенд ответит 409. */
export function jobActions(job: Job): JobAction[] {
  const actions: JobAction[] = []
  if (job.state === "queued" || job.state === "running") actions.push("pause", "cancel")
  if (job.state === "paused") actions.push("resume", "cancel")
  if (job.organize_state === "needs_decision") actions.push("decide")
  if (revealTarget(job)) actions.push("reveal")
  if (job.state === "failed" || job.state === "partial" || job.state === "canceled") actions.push("retry")
  if (!ACTIVE_JOB_STATES.has(job.state)) actions.push("remove")
  return actions
}

/** Скорость всех идущих треков и время до конца самого долгого. */
export function transferStats(job: Job): { speed: number | null; eta: number | null } {
  let speed = 0
  let eta = 0
  for (const item of job.items) {
    if (item.state !== "downloading") continue
    speed += item.speed ?? 0
    eta = Math.max(eta, item.eta ?? 0)
  }
  return { speed: speed || null, eta: eta || null }
}

export function milestoneKey(job: Pick<Job, "state" | "organize_state">): string {
  return `${job.state}:${job.organize_state ?? ""}`
}

/**
 * Итог задания для уведомления Windows: только переход из другого известного
 * состояния. Первое увиденное состояние молчит, чтобы старые задания не
 * уведомляли при открытии. «Нужно решение» уведомляет бэкенд событием notice.
 */
export function jobMilestone(previousKey: string | undefined, job: Job): { title: string; body: string } | null {
  if (previousKey === undefined || previousKey === milestoneKey(job)) return null
  if (job.state === "failed") return { title: "Загрузка не удалась", body: job.title }
  if (job.state !== "done" && job.state !== "partial") return null
  switch (job.organize_state) {
    case "pending":
    case "running":
    case "needs_decision":
      return null
    case "failed":
      return { title: "Загрузка готова", body: `«${job.title}»: организация не удалась` }
    case "in_inbox":
    case null:
      return { title: "Загрузка готова", body: `«${job.title}» во «Входящих»` }
    default:
      return {
        title: "Загрузка готова",
        body: job.state === "partial" ? `«${job.title}»: скачано не всё` : `«${job.title}» в библиотеке`,
      }
  }
}
