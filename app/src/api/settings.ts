import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { Schema } from "./types"

export type Tools = Schema<"ToolsDTO">
export type ToolStatus = Schema<"ToolStatusDTO">
export type RuntimeInfo = Schema<"RuntimeInfo">
export type UpdateCheck = Schema<"UpdateCheck">
export type Suggestions = Schema<"Suggestions">
export type VerifyResult = Schema<"VerifyResult">
export type KeyState = VerifyResult["lastfm"]
export type YoutubeCheck = Schema<"YoutubeCheck">
export type TemplateSet = components["schemas"]["TemplateSet"]
export type TemplatePreview = Schema<"TemplatePreview">
export type TemplateName = keyof TemplateSet
export type ExampleKind = TemplatePreview["examples"][number]["kind"]
export type ToolName = "ffmpeg" | "js_runtime" | "fpcalc"
export type SecretName = "lastfm_api_key" | "acoustid_api_key"
export type SecretsStatus = Record<SecretName, boolean>

export const TOOL_NAMES: readonly ToolName[] = ["ffmpeg", "js_runtime", "fpcalc"]
export const SECRET_NAMES: readonly SecretName[] = ["lastfm_api_key", "acoustid_api_key"]

/** Какие ключи заданы. Бэкенд отдаёт словарь; ключа нет в ответе, значит он не задан. */
export function secretsStatus(raw: Record<string, boolean> | undefined): SecretsStatus {
  return { lastfm_api_key: raw?.lastfm_api_key === true, acoustid_api_key: raw?.acoustid_api_key === true }
}

/** Заданы ли ключи; сами значения бэкенд не отдаёт никогда. Свежесть держит событие secrets. */
export function useSecretsStatus() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.secrets,
    queryFn: async () => secretsStatus(await call(() => api().GET("/api/secrets/status"))),
    enabled: ready,
  })
}

/** Сохраняет или удаляет ключи: строка задаёт ключ, null убирает. */
export function useSaveSecrets() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (values: Record<string, string | null>) => call(() => api().PUT("/api/secrets", { body: values })),
    onSuccess: (status) => client.setQueryData(keys.secrets, secretsStatus(status)),
  })
}

export function useVerifySecrets() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/secrets/verify")) })
}

/** Файл .env с ключами, который бэкенд нашёл сам (например, у music-tidy). */
export function useEnvCandidate() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.envCandidate,
    queryFn: () => call(() => api().GET("/api/secrets/env-candidate")),
    enabled: ready,
  })
}

/** Импорт ключей из .env: путь или null, тогда бэкенд берёт найденный файл. */
export function useImportEnv() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (path: string | null) => call(() => api().POST("/api/secrets/import-env", { body: { path } })),
    onSuccess: (result) => client.setQueryData(keys.secrets, secretsStatus(result.status)),
  })
}

/** Подсказки первого запуска: папка библиотеки, файл .env, почта для MusicBrainz. */
export function useSuggestions() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.suggestions,
    queryFn: () => call(() => api().GET("/api/onboarding/suggestions")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** Внешние программы и yt-dlp: найдены ли, версии, что ставится сейчас. */
export function useTools() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.tools,
    queryFn: () => call(() => api().GET("/api/tools")),
    enabled: ready,
  })
}

/** Проверка обновлений yt-dlp; время последней проверки приходит со списком инструментов. */
export function useCheckYtdlp() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => call(() => api().POST("/api/tools/ytdlp/check")),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.tools }),
  })
}

/** Обновление yt-dlp идёт в фоне; ход приходит событием ytdlp_update. */
export function useUpdateYtdlp() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/tools/ytdlp/update")) })
}

/** Установка программы идёт в фоне; ход приходит событием tool_install. */
export function useInstallTool() {
  return useMutation({
    mutationFn: (name: ToolName) => call(() => api().POST("/api/tools/{name}/install", { params: { path: { name } } })),
  })
}

export function useYoutubeCheck() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/youtube/check")) })
}

/** Живой пример шаблонов путей; прошлый ответ держится на экране, пока идёт новый запрос. */
export function useTemplatePreview(templates: TemplateSet) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.templatePreview(templates),
    queryFn: () => call(() => api().POST("/api/library/preview", { body: templates })),
    enabled: ready,
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

/** Забыть запомненные выборы и пропуски music-tidy. */
export function useClearChoices() {
  return useMutation({ mutationFn: () => call(() => api().POST("/api/organize/choices/clear")) })
}

export function useDeletePreset() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (presetId: string) =>
      call(() => api().DELETE("/api/presets/{preset_id}", { params: { path: { preset_id: presetId } } })),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.presets }),
  })
}
