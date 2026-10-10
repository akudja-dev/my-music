import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { type ItemPatch, patchJobItem, removeJob, upsertJob } from "@/api/cache"
import { type EventSocket, events } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { jobMilestone, milestoneKey } from "@/features/queue/status"
import { notifyInBackground } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { showNotice } from "./notices"

function patchLists(client: QueryClient, patch: ItemPatch): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => patchJobItem(list, patch))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => patchJobItem(list, patch))
}

function dropJob(client: QueryClient, id: string): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
}

function cachedMilestone(client: QueryClient, id: string): string | undefined {
  const cached =
    client.getQueryData<Job[]>(keys.jobs)?.find((job) => job.id === id) ??
    client.getQueryData<Job[]>(keys.activeJobs)?.find((job) => job.id === id)
  return cached ? milestoneKey(cached) : undefined
}

/**
 * События бэкенда обновляют кэш запросов: списки не перечитываются целиком.
 * Итог задания при окне в фоне даёт уведомление Windows.
 */
export function useEventSync(socket: EventSocket = events): void {
  const client = useQueryClient()
  useEffect(() => {
    const seen = new Map<string, string>()
    const stops = [
      socket.on("settings", (settings) => client.setQueryData(keys.settings, settings)),
      socket.on("job", (job) => {
        if (job.state === "done" || job.state === "partial") void client.invalidateQueries({ queryKey: keys.history })
        // Убранное из очереди задание ещё меняется организацией: история да, список нет.
        if (job.hidden) return dropJob(client, job.id)
        const milestone = jobMilestone(seen.get(job.id) ?? cachedMilestone(client, job.id), job)
        seen.set(job.id, milestoneKey(job))
        client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
        if (milestone) void notifyInBackground(milestone.title, milestone.body)
      }),
      socket.on("job_item", (item) => patchLists(client, item)),
      socket.on("job_progress", (progress) => patchLists(client, progress)),
      socket.on("job_removed", ({ id }) => dropJob(client, id)),
      socket.on("decisions", () => void client.invalidateQueries({ queryKey: keys.decisions })),
      socket.on("notice", (notice) => showNotice(notice, useNavigation.getState().navigate)),
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [client, socket])
}
