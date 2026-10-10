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
  setBusy: ({ busy, task, queued }) => set(busy ? { busy, task, queued } : { busy, task, queued, progress: null }),
  setProgress: (progress) => set({ progress }),
}))
