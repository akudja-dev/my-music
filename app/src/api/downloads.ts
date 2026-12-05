import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { Schema } from "./types"

export type ProbeResult = Schema<"ProbeResult">
export type Entry = Schema<"Entry">
export type FormatInfo = Schema<"FormatInfo">
export type Chapter = Schema<"Chapter">
export type TagGuess = Schema<"TagGuess">
export type SearchResult = Schema<"SearchResult">
export type SearchItem = Schema<"SearchItem">
export type SearchSource = SearchItem["source"]
export type Prediction = Schema<"PredictionDTO">
export type Candidate = Schema<"CandidateDTO">
export type PredictedTrack = Schema<"PredictedTrackDTO">
export type Preset = Schema<"Preset">
export type DownloadOptions = Schema<"DownloadOptions">
export type HistoryItem = Schema<"HistoryItem">
export type JobMode = "album" | "tracks"
export type CreateJobBody = components["schemas"]["CreateJobRequest"]
export type PredictBody = components["schemas"]["PredictRequest"]
export type TagPatch = components["schemas"]["TagGuess"]

/** Бэкенд держит превью 30 минут; здесь чуть меньше, чтобы не ссылаться на устаревшее. */
const PROBE_TTL = 25 * 60 * 1000

export function probeQuery(url: string, enabled: boolean) {
  return queryOptions({
    queryKey: ["probe", url] as const,
    queryFn: () => call(() => api().POST("/api/probe", { body: { url } })),
    enabled,
    staleTime: PROBE_TTL,
    gcTime: PROBE_TTL,
    retry: false,
  })
}

export function useProbe(url: string) {
  const ready = useBackendReady()
  return useQuery(probeQuery(url, ready))
}

export function useSearch(query: string, source: SearchSource) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: ["search", source, query] as const,
    queryFn: () => call(() => api().POST("/api/search", { body: { query, source } })),
    enabled: ready && query.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

/** Прогноз «Как будет сохранено»; body null значит, что прогноз ещё не нужен. */
export function usePrediction(body: PredictBody | null) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: ["predict", body] as const,
    queryFn: () => call(() => api().POST("/api/organize/predict", { body: body as PredictBody })),
    enabled: ready && body !== null,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
}

export function useCreateJob() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateJobBody) => call(() => api().POST("/api/jobs", { body })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["jobs"] }),
  })
}

export function usePresets() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.presets,
    queryFn: () => call(() => api().GET("/api/presets")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useCreatePreset() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; options: DownloadOptions }) => call(() => api().POST("/api/presets", { body })),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.presets }),
  })
}

export function useRecentHistory(limit = 6) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: [...keys.history, "recent", limit] as const,
    queryFn: () => call(() => api().GET("/api/history", { params: { query: { limit } } })),
    enabled: ready,
  })
}
