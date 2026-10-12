import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { WindowFrame } from "./WindowFrame"

const win = { maximized: false, resized: null as null | (() => void) }

vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    isMaximized: () => Promise.resolve(win.maximized),
    onResized: (handler: () => void) => {
      win.resized = handler
      return Promise.resolve(() => {
        win.resized = null
      })
    },
  }),
}))

afterEach(() => {
  Reflect.deleteProperty(window, "__TAURI_INTERNALS__")
  win.maximized = false
  win.resized = null
})

describe("WindowFrame", () => {
  it("в окне Tauri включает свои углы и снимает их при развороте", async () => {
    Object.defineProperty(window, "__TAURI_INTERNALS__", { value: {}, configurable: true })
    const root = document.documentElement
    render(<WindowFrame />)
    expect(root.dataset.shell).toBe("tauri")
    await vi.waitFor(() => expect(root.dataset.maximized).toBe("false"))
    win.maximized = true
    win.resized?.()
    await vi.waitFor(() => expect(root.dataset.maximized).toBe("true"))
  })

  it("в браузере окно не помечается: углы остаются прямыми", () => {
    render(<WindowFrame />)
    expect(document.documentElement.dataset.shell).toBeUndefined()
    expect(document.documentElement.dataset.maximized).toBeUndefined()
  })
})
