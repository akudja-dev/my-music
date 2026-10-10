import { type QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { removeJob, upsertJob } from "./cache"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { Job } from "./types"

export type JobCommand = "pause" | "resume" | "cancel" | "retry"

export const HISTORY_PAGE = 50

/** Все задания очереди: идущие и завершённые, пока их не очистили. */
export function useJobs() {
  const ready = useBackendReady()
  return useQuery({ queryKey: keys.jobs, queryFn: () => call(() => api().GET("/api/jobs")), enabled: ready })
}

function storeJob(client: QueryClient, job: Job): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
}

export function useJobCommand() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, command }: { id: string; command: JobCommand }) =>
      call(() => api().POST("/api/jobs/{job_id}/{action}", { params: { path: { job_id: id, action: command } } })),
    onSuccess: (job) => storeJob(client, job),
  })
}

export function useRemoveJob() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => call(() => api().DELETE("/api/jobs/{job_id}", { params: { path: { job_id: id } } })),
    onSuccess: (_result, id) => {
      client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
      client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
    },
  })
}

export function useClearFinished() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => call(() => api().POST("/api/jobs/clear-finished")),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["jobs"] }),
  })
}

/** История скачанного: поиск и подгрузка страницами по HISTORY_PAGE. */
export function useHistory(query: string) {
  const ready = useBackendReady()
  return useInfiniteQuery({
    queryKey: [...keys.history, "list", query] as const,
    queryFn: ({ pageParam }) =>
      call(() =>
        api().GET("/api/history", { params: { query: { q: query, limit: HISTORY_PAGE, offset: pageParam } } }),
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === HISTORY_PAGE ? pages.length * HISTORY_PAGE : undefined),
    enabled: ready,
  })
}
