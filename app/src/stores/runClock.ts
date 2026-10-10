import { create } from "zustand"
import type { RunProgress } from "@/api/runs"

/** Секунд до конца стадии по скорости с её начала; null, пока оценивать рано или нечего. */
export function estimateEta(startedAt: number, now: number, current: number, total: number | null): number | null {
  if (!total || current <= 0 || current >= total) return null
  const elapsed = (now - startedAt) / 1000
  if (elapsed < 2) return null
  return Math.round((elapsed / current) * (total - current))
}

interface RunClock {
  stage: string | null
  startedAt: number
  eta: number | null
}

interface RunClockState {
  clocks: Record<string, RunClock>
  tick: (event: RunProgress, now?: number) => void
}

/** Часы стадий разбора: когда началась текущая стадия и сколько ей осталось. */
export const useRunClock = create<RunClockState>()((set) => ({
  clocks: {},
  tick: (event, now = Date.now()) =>
    set((state) => {
      const previous = state.clocks[event.run_id]
      const startedAt = previous && previous.stage === event.stage ? previous.startedAt : now
      const clock = { stage: event.stage, startedAt, eta: estimateEta(startedAt, now, event.current, event.total) }
      return { clocks: { ...state.clocks, [event.run_id]: clock } }
    }),
}))
