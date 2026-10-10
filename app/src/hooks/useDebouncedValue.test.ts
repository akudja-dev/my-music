import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useDebouncedValue } from "./useDebouncedValue"

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("useDebouncedValue", () => {
  it("отдаёт новое значение после паузы во вводе", () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 500), {
      initialProps: { value: "a" },
    })
    expect(result.current).toBe("a")
    rerender({ value: "ab" })
    act(() => vi.advanceTimersByTime(300))
    rerender({ value: "abc" })
    act(() => vi.advanceTimersByTime(300))
    expect(result.current).toBe("a")
    act(() => vi.advanceTimersByTime(200))
    expect(result.current).toBe("abc")
  })
})
