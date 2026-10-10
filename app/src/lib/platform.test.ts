import { invoke } from "@tauri-apps/api/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { isTauri, openFolder, openUrl, platformInfo, systemAccent } from "./platform"

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }))

function enterTauri() {
  Object.defineProperty(window, "__TAURI_INTERNALS__", { value: {}, configurable: true })
}

afterEach(() => {
  Reflect.deleteProperty(window, "__TAURI_INTERNALS__")
})

describe("в браузере", () => {
  it("не Tauri, без Mica и системного акцента", async () => {
    expect(isTauri()).toBe(false)
    expect(await platformInfo()).toEqual({ mica: false, build: 0 })
    expect(await systemAccent()).toBeNull()
  })
  it("ссылка открывается в новой вкладке", async () => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null)
    await openUrl("https://musicbrainz.org")
    expect(opened).toHaveBeenCalledWith("https://musicbrainz.org", "_blank", "noopener,noreferrer")
    expect(invoke).not.toHaveBeenCalled()
  })
})

describe("в Tauri", () => {
  it("зовёт команды оболочки", async () => {
    enterTauri()
    vi.mocked(invoke).mockResolvedValue({ mica: true, build: 26100 })
    expect(await platformInfo()).toEqual({ mica: true, build: 26100 })
    await openFolder("C:\\Music")
    expect(invoke).toHaveBeenCalledWith("platform_info")
    expect(invoke).toHaveBeenCalledWith("open_folder", { path: "C:\\Music" })
  })
})
