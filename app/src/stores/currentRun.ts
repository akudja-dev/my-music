import { create } from "zustand"

interface CurrentRunState {
  /** Открытый разбор; null, пока он не выбран: тогда берётся последний из бэкенда. */
  runId: string | null
  /** Пользователь начал заново: показывать настройку, а не последний разбор. */
  setup: boolean
  open: (runId: string) => void
  startOver: () => void
}

/** Какой разбор открыт на вкладке «Разбор папки»; переживает переход между вкладками. */
export const useCurrentRun = create<CurrentRunState>()((set) => ({
  runId: null,
  setup: false,
  open: (runId) => set({ runId, setup: false }),
  startOver: () => set({ runId: null, setup: true }),
}))
