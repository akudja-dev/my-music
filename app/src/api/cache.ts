import type { Job, JobItem } from "./types"

/** Те же состояния, что у GET /api/jobs?active=true. */
export const ACTIVE_JOB_STATES: ReadonlySet<Job["state"]> = new Set<Job["state"]>(["queued", "running", "paused"])

export function isActiveJob(job: Pick<Job, "state">): boolean {
  return ACTIVE_JOB_STATES.has(job.state)
}

/** Прогресс и счётчики задания: как Job.progress и Job.counts на бэкенде. */
export function summarizeItems(items: JobItem[]): Pick<Job, "progress" | "counts"> {
  const counts = { total: items.length, done: 0, failed: 0, active: 0, queued: 0 }
  let sum = 0
  for (const item of items) {
    sum += item.progress
    if (item.state === "done") counts.done += 1
    else if (item.state === "failed") counts.failed += 1
    else if (item.state === "downloading" || item.state === "processing") counts.active += 1
    else if (item.state === "queued") counts.queued += 1
  }
  const progress = items.length ? Math.round((sum / items.length) * 10000) / 10000 : 0
  return { progress, counts }
}

/** Вставляет или заменяет задание. activeOnly: список только активных заданий. */
export function upsertJob(list: Job[] | undefined, job: Job, activeOnly = false): Job[] | undefined {
  if (!list) return list
  const index = list.findIndex((entry) => entry.id === job.id)
  if (activeOnly && !isActiveJob(job)) return index === -1 ? list : list.filter((entry) => entry.id !== job.id)
  if (index === -1) return [job, ...list]
  const next = list.slice()
  next[index] = job
  return next
}

export function removeJob(list: Job[] | undefined, id: string): Job[] | undefined {
  return list?.filter((entry) => entry.id !== id)
}

export type ItemPatch = Partial<JobItem> & Pick<JobItem, "id" | "job_id">

/** Обновляет трек внутри задания: полное состояние (job_item) или прогресс (job_progress). */
export function patchJobItem(list: Job[] | undefined, patch: ItemPatch): Job[] | undefined {
  if (!list) return list
  const jobIndex = list.findIndex((job) => job.id === patch.job_id)
  if (jobIndex === -1) return list
  const job = list[jobIndex]
  const itemIndex = job.items.findIndex((item) => item.id === patch.id)
  if (itemIndex === -1) return list
  const items = job.items.slice()
  items[itemIndex] = { ...items[itemIndex], ...patch }
  const next = list.slice()
  next[jobIndex] = { ...job, items, ...summarizeItems(items) }
  return next
}
