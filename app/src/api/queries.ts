import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useConnection } from "@/stores/connection"
import { api, call } from "./client"
import type { Settings } from "./types"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
})

/** Ключи кэша. Списки заданий: все и только активные. */
export const keys = {
  health: ["health"] as const,
  settings: ["settings"] as const,
  jobs: ["jobs", "all"] as const,
  activeJobs: ["jobs", "active"] as const,
  decisions: ["decisions"] as const,
  decision: (groupId: string) => ["decision", groupId] as const,
  inbox: ["inbox"] as const,
  journals: ["journals"] as const,
  journal: (name: string) => ["journal", name] as const,
  runs: ["runs"] as const,
  run: (runId: string) => ["run", runId] as const,
  presets: ["presets"] as const,
  history: ["history"] as const,
  secrets: ["secrets"] as const,
  envCandidate: ["envCandidate"] as const,
  suggestions: ["suggestions"] as const,
  tools: ["tools"] as const,
  templatePreview: (templates: object) => ["templatePreview", templates] as const,
  collection: ["collection"] as const,
  collectionCheck: (body: object | null) => ["collectionCheck", body] as const,
}

export type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T
export type SettingsPatch = DeepPartial<Settings>

/** Запросы ждут, пока оболочка сообщит адрес бэкенда. */
export function useBackendReady(): boolean {
  return useConnection((state) => state.endpoint !== null)
}

export function useHealth() {
  const ready = useBackendReady()
  return useQuery({ queryKey: keys.health, queryFn: () => call(() => api().GET("/api/health")), enabled: ready })
}

/** Настройки держатся свежими событием settings, поэтому сами не устаревают. */
export function useSettings() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => call(() => api().GET("/api/settings")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useUpdateSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (patch: SettingsPatch) => call(() => api().PUT("/api/settings", { body: patch })),
    onSuccess: (settings) => client.setQueryData(keys.settings, settings),
  })
}

export function useActiveJobs() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.activeJobs,
    queryFn: () => call(() => api().GET("/api/jobs", { params: { query: { active: true } } })),
    enabled: ready,
  })
}

export function useDecisions() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.decisions,
    queryFn: () => call(() => api().GET("/api/organize/decisions")),
    enabled: ready,
  })
}

/**
 * Счётчики для бейджей и кольца в шапке. Кэш активных заданий патчится каждым
 * тиком прогресса: без select оболочка перерисовывалась бы несколько раз в секунду,
 * хотя число заданий и средний прогресс меняются редко.
 */
export function useActiveJobCount() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.activeJobs,
    queryFn: () => call(() => api().GET("/api/jobs", { params: { query: { active: true } } })),
    enabled: ready,
    select: (jobs) => jobs.length,
  })
}

export function useActiveJobSummary() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.activeJobs,
    queryFn: () => call(() => api().GET("/api/jobs", { params: { query: { active: true } } })),
    enabled: ready,
    select: (jobs) => ({
      count: jobs.length,
      progress: jobs.length ? jobs.reduce((sum, job) => sum + job.progress, 0) / jobs.length : 0,
    }),
  })
}

export function useDecisionsCount() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.decisions,
    queryFn: () => call(() => api().GET("/api/organize/decisions")),
    enabled: ready,
    select: (decisions) => decisions.length,
  })
}
