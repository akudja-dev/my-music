import createClient, { type Client, type ClientOptions } from "openapi-fetch"
import { t } from "@/i18n"
import type { Endpoint } from "./backend"
import type { paths } from "./schema"
import type { DeepRequired, ErrorInfo } from "./types"

/** Ошибка запроса к бэкенду. Статус 0 значит, что сервис недоступен. */
export class ApiError extends Error {
  readonly status: number
  readonly info: ErrorInfo | null

  constructor(status: number, detail: unknown) {
    super(errorMessage(status, detail))
    this.name = "ApiError"
    this.status = status
    this.info = errorInfo(detail)
  }
}

/** Понятная ошибка загрузки (code, message, action), если бэкенд прислал её в detail. */
export function errorInfo(detail: unknown): ErrorInfo | null {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return null
  if (!("code" in detail) || !("message" in detail)) return null
  const value = detail as { code: unknown; message: unknown; action?: unknown }
  return {
    code: String(value.code),
    message: String(value.message),
    action: typeof value.action === "string" ? value.action : null,
  }
}

export function errorMessage(status: number, detail: unknown): string {
  if (typeof detail === "string" && detail) return detail
  const info = errorInfo(detail)
  if (info) return info.message
  if (Array.isArray(detail)) {
    const parts = detail
      .map((item) => (item && typeof item === "object" && "msg" in item ? String((item as { msg: unknown }).msg) : ""))
      .filter(Boolean)
    if (parts.length) return parts.join("; ")
  }
  return status === 0 ? t("Нет соединения с сервисом") : t("Ошибка сервиса ({status})", { status })
}

let endpoint: Endpoint | null = null
let client: Client<paths> | null = null

/** Адрес и токен бэкенда; null, пока сервис не готов. fetch подменяется в тестах. */
export function configureApi(next: Endpoint | null, fetchImpl?: ClientOptions["fetch"]): void {
  endpoint = next
  client = next
    ? createClient<paths>({ baseUrl: next.url, headers: { Authorization: `Bearer ${next.token}` }, fetch: fetchImpl })
    : null
}

export function currentEndpoint(): Endpoint | null {
  return endpoint
}

export function api(): Client<paths> {
  if (!client) throw new ApiError(0, t("Сервис ещё не запущен"))
  return client
}

interface FetchResult<T> {
  data?: T
  error?: unknown
  response: Response
}

/**
 * Данные ответа или ApiError: и для HTTP-ошибок, и для обрыва связи.
 * Пример: `const settings = await call(() => api().GET("/api/settings"))`.
 */
export async function call<T>(
  request: Promise<FetchResult<T>> | (() => Promise<FetchResult<T>>),
): Promise<DeepRequired<T>> {
  let result: FetchResult<T>
  try {
    result = await (typeof request === "function" ? request() : request)
  } catch (cause) {
    if (cause instanceof ApiError) throw cause
    throw new ApiError(0, null)
  }
  if (!result.response.ok) {
    const error = result.error
    const detail = error && typeof error === "object" && "detail" in error ? (error as { detail: unknown }).detail : error
    throw new ApiError(result.response.status, detail)
  }
  // Слепое приведение верило бы и пустому ответу: явная ошибка на границе API
  // лучше, чем undefined, который упадёт в случайном компоненте.
  // 204 это законный пустой ответ: удаление пресета, задания, разбора.
  const emptyOk = result.response.status === 204 || result.response.status === 205
  if (!emptyOk && (result.data === undefined || result.data === null)) {
    throw new ApiError(result.response.status, t("Сервис вернул пустой ответ"))
  }
  return result.data as DeepRequired<T>
}

/** Адрес для <img> и <audio>: заголовок им не задать, токен идёт параметром t. */
export function mediaUrl(path: string, params: Record<string, string> = {}): string | null {
  if (!endpoint) return null
  const query = new URLSearchParams({ ...params, t: endpoint.token })
  return `${endpoint.url}${path}?${query.toString()}`
}

export const fileAudioUrl = (filePath: string) => mediaUrl("/api/files/audio", { path: filePath })
export const fileCoverUrl = (filePath: string) => mediaUrl("/api/covers/file", { path: filePath })
/** Миниатюра обложки релиза через бэкенд: кэш на диске и запасной Deezer, если archive.org недоступен. */
export const releaseCoverUrl = (releaseId: string, artist: string, album: string) =>
  mediaUrl(`/api/covers/release/${encodeURIComponent(releaseId)}`, { artist, album })
export const previewAudioUrl = (probeId: string, entryId: string) =>
  mediaUrl(`/api/preview/${encodeURIComponent(probeId)}/${encodeURIComponent(entryId)}/audio`)
