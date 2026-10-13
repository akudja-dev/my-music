import { render } from "@testing-library/react"
import { invoke } from "@tauri-apps/api/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { WindowBackdrop } from "./WindowBackdrop"

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }))

function enterTauri(blurred: boolean) {
  Object.defineProperty(window, "__TAURI_INTERNALS__", { value: {}, configurable: true })
  vi.mocked(invoke).mockResolvedValue({ blurred })
}

afterEach(() => {
  Reflect.deleteProperty(window, "__TAURI_INTERNALS__")
  vi.mocked(invoke).mockReset()
})

describe("WindowBackdrop", () => {
  it("с системным блюром заливка окна полупрозрачная", async () => {
    enterTauri(true)
    render(<WindowBackdrop />)
    await vi.waitFor(() => expect(document.documentElement.dataset.blur).toBe("on"))
    expect(invoke).toHaveBeenCalledWith("platform_info")
  })

  it("без прозрачности в Windows окно красит свой фон", async () => {
    enterTauri(false)
    render(<WindowBackdrop />)
    await vi.waitFor(() => expect(document.documentElement.dataset.blur).toBe("off"))
  })

  it("в браузере блюра нет и оболочку не спрашивают", async () => {
    render(<WindowBackdrop />)
    await vi.waitFor(() => expect(document.documentElement.dataset.blur).toBe("off"))
    expect(invoke).not.toHaveBeenCalled()
  })
})
