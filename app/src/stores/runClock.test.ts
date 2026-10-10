import { beforeEach, describe, expect, it } from "vitest"
import { estimateEta, useRunClock } from "./runClock"

beforeEach(() => {
  useRunClock.setState({ clocks: {} })
})

describe("estimateEta", () => {
  it("по скорости с начала стадии; рано, в начале и в конце оценки нет", () => {
    expect(estimateEta(0, 10_000, 10, 30)).toBe(20)
    expect(estimateEta(0, 1_000, 1, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 0, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 30, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 5, null)).toBeNull()
  })
})

describe("useRunClock", () => {
  it("смена стадии перезапускает часы", () => {
    const { tick } = useRunClock.getState()
    tick({ run_id: "r", stage: "scan", current: 1, total: 10, message: "" }, 0)
    tick({ run_id: "r", stage: "scan", current: 5, total: 10, message: "" }, 10_000)
    expect(useRunClock.getState().clocks.r).toMatchObject({ stage: "scan", startedAt: 0, eta: 10 })
    tick({ run_id: "r", stage: "identify", current: 1, total: 4, message: "" }, 12_000)
    expect(useRunClock.getState().clocks.r).toMatchObject({ stage: "identify", startedAt: 12_000, eta: null })
  })
})
