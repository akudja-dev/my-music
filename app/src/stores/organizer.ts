import { create } from "zustand"
import type { EventPayloads } from "@/api/types"

type BusyEvent = EventPayloads["organizer"]
type ProgressEvent = EventPayloads["organizer_progress"]

interface OrganizerState {
  busy: boolean
  /** Задача очереди организатора: «Опознаю входящие», «Организация «...»». */
  task: string | null
  queued: number
  progress: ProgressEvent | null
  setBusy: (event: BusyEvent) => void
  setProgress: (event: ProgressEvent) => void
}

/** Чем занят организатор: задача, очередь и ход текущей задачи из событий бэкенда. */
export const useOrganizer = create<OrganizerState>()((set) => ({
  busy: false,
  task: null,
  queued: 0,
  progress: null,
  // Прогресс прореживается шиной и может прийти после конца задачи: тогда он уже не нужен.
  setBusy: ({ busy, task, queued }) =>
    set((state) => ({ busy, task, queued, progress: busy && task === state.task ? state.progress : null })),
  setProgress: (progress) => set((state) => (state.busy ? { progress } : {})),
}))
