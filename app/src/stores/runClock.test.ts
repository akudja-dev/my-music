import { beforeEach, describe, expect, it } from "vitest"
import { estimateEta, useRunClock } from "./runClock"

beforeEach(() => {
  useRunClock.setState({ clocks: {} })
})

describe("estimateEta", () => {
  it("по скорости с начала стадии; рано, в начале и в конце оценки нет", () => {
    expect(estimateEta(0, 10_000, 0, 10, 30)).toBe(20)
    expect(estimateEta(0, 1_000, 0, 1, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 0, 0, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 0, 30, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 0, 5, null)).toBeNull()
  })

  it("скорость считается от шага, с которым стадия попала на глаза", () => {
    expect(estimateEta(0, 4_000, 2, 4, 10)).toBe(12)
    expect(estimateEta(0, 4_000, 4, 4, 10)).toBeNull()
  })
})

describe("useRunClock", () => {
  it("смена стадии перезапускает часы", () => {
    const { tick } = useRunClock.getState()
    tick({ run_id: "r", stage: "scan", current: 1, total: 10, message: "" }, 0)
    tick({ run_id: "r", stage: "scan", current: 5, total: 10, message: "" }, 10_000)
    expect(useRunClock.getState().clocks.r).toMatchObject({ stage: "scan", startedAt: 0, from: 1, eta: 13 })
    tick({ run_id: "r", stage: "identify", current: 1, total: 4, message: "" }, 12_000)
    expect(useRunClock.getState().clocks.r).toMatchObject({ stage: "identify", startedAt: 12_000, from: 1, eta: null })
  })
})
