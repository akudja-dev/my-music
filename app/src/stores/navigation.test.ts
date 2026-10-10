import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "./navigation"

const initial = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initial, true)
})

describe("useNavigation", () => {
  it("переход в раздел закрывает палитру и помнит вкладку", () => {
    useNavigation.getState().setPaletteOpen(true)
    useNavigation.getState().navigate("organize", "inbox")
    const state = useNavigation.getState()
    expect(state.section).toBe("organize")
    expect(state.tabs.organize).toBe("inbox")
    expect(state.paletteOpen).toBe(false)
  })

  it("переход без вкладки не сбрасывает выбранную раньше", () => {
    useNavigation.getState().setTab("queue", "history")
    useNavigation.getState().navigate("queue")
    expect(useNavigation.getState().tabs.queue).toBe("history")
  })
})
