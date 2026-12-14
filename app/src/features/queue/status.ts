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
import { t } from "@/i18n"
import { capitalize } from "@/lib/format"

export interface StatusView {
  label: string
  tone: StatusTone
  icon: LucideIcon
  /** Идёт работа: иконка вращается. */
  spin?: boolean
}

/** Что показать у задания: загрузка, затем организация и её итог. */
export function jobStatus(job: Job): StatusView {
  const progress = job.kind === "playlist" ? { done: job.counts.done, total: job.counts.total } : null
  switch (job.state) {
    case "queued":
      return { label: t("В очереди", undefined, "status"), tone: "muted", icon: Clock }
    case "paused":
      return { label: t("Пауза", undefined, "status"), tone: "muted", icon: Pause }
    case "canceled":
      return { label: t("Отменено", undefined, "status"), tone: "muted", icon: Ban }
    case "failed":
      return { label: t("Ошибка", undefined, "status"), tone: "destructive", icon: OctagonAlert }
    case "running": {
      const downloading = job.items.some((item) => item.state === "downloading")
      const processing = job.items.some((item) => item.state === "processing")
      if (processing && !downloading) {
        return {
          label: progress ? t("Обработка: {done} из {total}", progress, "status") : t("Обработка", undefined, "status"),
          tone: "primary",
          icon: LoaderCircle,
          spin: true,
        }
      }
      return {
        label: progress ? t("Загрузка: {done} из {total}", progress, "status") : t("Загрузка", undefined, "status"),
        tone: "primary",
        icon: ArrowDownToLine,
      }
    }
    case "done":
    case "partial":
      return finishedStatus(job)
  }
}

/** Организация в работе или ждёт решения важнее итога; частичный итог важнее «Входящих». */
function finishedStatus(job: Job): StatusView {
  switch (job.organize_state) {
    case "pending":
    case "running":
      return { label: t("Организация", undefined, "status"), tone: "info", icon: Sparkles }
    case "needs_decision":
      return { label: t("Требует решения", undefined, "status"), tone: "warning", icon: CircleHelp }
    case "failed":
      return { label: t("Ошибка организации", undefined, "status"), tone: "destructive", icon: CircleAlert }
  }
  if (job.state === "partial") {
    return {
      label: t("Готово частично: {done} из {total}", { done: job.counts.done, total: job.counts.total }, "status"),
      tone: "warning",
      icon: CircleAlert,
    }
  }
  return job.organize_state === "done"
    ? { label: t("Готово", undefined, "status"), tone: "success", icon: CircleCheck }
    : { label: t("Во входящих", undefined, "status"), tone: "info", icon: Inbox }
}

/** Состояние трека внутри задания. */
export function itemStatus(item: JobItem): StatusView {
  switch (item.state) {
    case "queued":
      return { label: t("В очереди", undefined, "status"), tone: "muted", icon: Clock }
    case "paused":
      return { label: t("Пауза", undefined, "status"), tone: "muted", icon: Pause }
    case "canceled":
      return { label: t("Отменено", undefined, "status"), tone: "muted", icon: Ban }
    case "failed":
      return { label: t("Ошибка", undefined, "status"), tone: "destructive", icon: OctagonAlert }
    case "downloading":
      return { label: t("Загрузка", undefined, "status"), tone: "primary", icon: ArrowDownToLine }
    case "processing":
      return {
        label: item.stage ?? t("Обработка", undefined, "status"),
        tone: "primary",
        icon: LoaderCircle,
        spin: true,
      }
    case "done":
      if (item.final_path) return { label: t("В библиотеке", undefined, "status"), tone: "success", icon: CircleCheck }
      if (item.organize_note) return { label: capitalize(item.organize_note), tone: "info", icon: Inbox }
      return { label: t("Скачано", undefined, "status"), tone: "success", icon: CircleCheck }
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
  }
  if (job.state === "partial") return { title: "Загрузка готова", body: `«${job.title}»: скачано не всё` }
  return {
    title: "Загрузка готова",
    body: job.organize_state === "done" ? `«${job.title}» в библиотеке` : `«${job.title}» во «Входящих»`,
  }
}
