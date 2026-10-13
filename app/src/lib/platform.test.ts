import { invoke } from "@tauri-apps/api/core"
import { afterEach, describe, expect, it, vi } from "vitest"
import { isTauri, openFolder, openUrl, pickFile, platformInfo, systemAccent } from "./platform"

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }))

function enterTauri() {
  Object.defineProperty(window, "__TAURI_INTERNALS__", { value: {}, configurable: true })
}

afterEach(() => {
  Reflect.deleteProperty(window, "__TAURI_INTERNALS__")
})

describe("в браузере", () => {
  it("не Tauri, без системного акцента и блюра", async () => {
    expect(isTauri()).toBe(false)
    expect(await systemAccent()).toBeNull()
    expect(await platformInfo()).toEqual({ blurred: false })
  })
  it("ссылка открывается в новой вкладке", async () => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null)
    await openUrl("https://musicbrainz.org")
    expect(opened).toHaveBeenCalledWith("https://musicbrainz.org", "_blank", "noopener,noreferrer")
    expect(invoke).not.toHaveBeenCalled()
  })
  it("файл в браузере спрашивается текстом", async () => {
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("  C:\\cookies.txt  ")
    expect(await pickFile("Файл cookies")).toBe("C:\\cookies.txt")
    prompt.mockReturnValue("")
    expect(await pickFile("Файл cookies")).toBeNull()
    prompt.mockRestore()
  })
})

describe("в Tauri", () => {
  it("зовёт команды оболочки", async () => {
    enterTauri()
    vi.mocked(invoke).mockResolvedValue("#0078d4")
    expect(await systemAccent()).toBe("#0078d4")
    await openFolder("C:\\Music")
    expect(invoke).toHaveBeenCalledWith("system_accent")
    expect(invoke).toHaveBeenCalledWith("open_folder", { path: "C:\\Music" })
  })
})
