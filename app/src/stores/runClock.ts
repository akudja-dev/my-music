import { create } from "zustand"
import type { RunProgress } from "@/api/runs"

/**
 * Секунд до конца стадии по скорости с момента, когда стадия попала на глаза;
 * null, пока оценивать рано или нечего. События прореживаются, поэтому первый
 * увиденный шаг стадии бывает не нулевым: скорость считается от него (from).
 */
export function estimateEta(
  startedAt: number,
  now: number,
  from: number,
  current: number,
  total: number | null,
): number | null {
  if (!total || current <= from || current >= total) return null
  const elapsed = (now - startedAt) / 1000
  if (elapsed < 2) return null
  return Math.round((elapsed / (current - from)) * (total - current))
}

interface RunClock {
  stage: string | null
  startedAt: number
  /** Шаг стадии в момент startedAt. */
  from: number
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
      const same = previous !== undefined && previous.stage === event.stage
      const startedAt = same ? previous.startedAt : now
      const from = same ? previous.from : event.current
      const clock = { stage: event.stage, startedAt, from, eta: estimateEta(startedAt, now, from, event.current, event.total) }
      return { clocks: { ...state.clocks, [event.run_id]: clock } }
    }),
}))
