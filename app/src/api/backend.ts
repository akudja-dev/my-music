import { invoke } from "@tauri-apps/api/core"
import { type UnlistenFn, listen } from "@tauri-apps/api/event"
import { isTauri } from "@/lib/platform"

export interface Endpoint {
  url: string
  token: string
}

/** Статус бэкенда от оболочки: событие backend://status и команда backend_status. */
export type BackendState =
  | { state: "starting" }
  | { state: "ready"; port: number; pid: number }
  | { state: "restarting"; attempt: number; message: string }
  | { state: "failed"; message: string }

type Env = Record<string, string | boolean | undefined>

/** Бэкенд для работы в браузере без Tauri: VITE_BACKEND_URL и VITE_BACKEND_TOKEN. */
export function devEndpoint(env: Env = import.meta.env): Endpoint | null {
  const url = env.VITE_BACKEND_URL
  const token = env.VITE_BACKEND_TOKEN
  if (typeof url !== "string" || typeof token !== "string" || !url || !token) return null
  return { url: url.replace(/\/+$/, ""), token }
}

export async function fetchEndpoint(env: Env = import.meta.env): Promise<Endpoint | null> {
  if (!isTauri()) return devEndpoint(env)
  return invoke<Endpoint | null>("backend_endpoint")
}

export async function fetchBackendState(env: Env = import.meta.env): Promise<BackendState> {
  if (isTauri()) return invoke<BackendState>("backend_status")
  return devEndpoint(env)
    ? { state: "ready", port: 0, pid: 0 }
    : { state: "failed", message: "не задан адрес бэкенда (VITE_BACKEND_URL и VITE_BACKEND_TOKEN)" }
}

export function onBackendState(handler: (state: BackendState) => void): Promise<UnlistenFn> {
  if (!isTauri()) return Promise.resolve(() => undefined)
  return listen<BackendState>("backend://status", (event) => handler(event.payload))
}

export async function restartBackend(): Promise<void> {
  if (isTauri()) await invoke("restart_backend")
}
