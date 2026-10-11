import { create } from "zustand"
import type { EventPayloads } from "@/api/types"

export type ToolInstall = EventPayloads["tool_install"]
export type YtdlpUpdate = EventPayloads["ytdlp_update"]

interface ToolsActivityState {
  /** Последнее событие установки по имени программы. */
  installs: Partial<Record<string, ToolInstall>>
  /** Идущее или неудачное обновление yt-dlp; после успеха null: дальше правда в pending_restart. */
  ytdlp: YtdlpUpdate | null
  onInstall: (event: ToolInstall) => void
  onYtdlp: (event: YtdlpUpdate) => void
}

/** Ход фоновых установок и обновления yt-dlp из событий бэкенда. */
export const useToolsActivity = create<ToolsActivityState>()((set) => ({
  installs: {},
  ytdlp: null,
  onInstall: (event) => set((state) => ({ installs: { ...state.installs, [event.name]: event } })),
  onYtdlp: (event) => set({ ytdlp: event.state === "done" ? null : event }),
}))

/** Установка начата или качается. */
export function installing(event: ToolInstall | undefined): boolean {
  return event?.state === "started" || event?.state === "downloading"
}

/** Доля скачанного для полосы прогресса; null, пока размер неизвестен. */
export function installProgress(event: ToolInstall | undefined): number | null {
  if (event?.state !== "downloading" || !event.total) return null
  return Math.min(1, (event.done ?? 0) / event.total)
}
