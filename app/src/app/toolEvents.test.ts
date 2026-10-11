import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { useToolsActivity } from "@/stores/toolsActivity"
import { makeToolStatus } from "@/test/fixtures"
import { createTestClient } from "@/test/render"
import { onToolInstall, onYtdlpUpdate } from "./toolEvents"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

beforeEach(() => {
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

describe("события инструментов", () => {
  it("установка: итог тостом, список инструментов перечитывается", () => {
    const client = createTestClient()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    const status = makeToolStatus({ name: "fpcalc" })
    onToolInstall(client, { name: "fpcalc", state: "done", done: null, total: null, status, message: null })
    expect(toast.success).toHaveBeenCalledWith("fpcalc установлен")
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.tools })
    onToolInstall(client, { name: "js_runtime", state: "error", done: null, total: null, status: null, message: "нет сети" })
    expect(toast.error).toHaveBeenCalledWith("Не удалось установить JS-рантайм: нет сети")
    expect(useToolsActivity.getState().installs.js_runtime?.state).toBe("error")
  })

  it("обновление yt-dlp: перечитываются инструменты и состояние сервиса", () => {
    const client = createTestClient()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    onYtdlpUpdate(client, { state: "done", message: null, versions: { "yt-dlp": "2026.10.05" }, restart_required: true })
    expect(toast.success).toHaveBeenCalledWith("yt-dlp обновлён: новая версия заработает после перезапуска сервиса", {
      action: undefined,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.tools })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.health })
    onYtdlpUpdate(client, { state: "error", message: "PyPI недоступен", versions: null, restart_required: null })
    expect(toast.error).toHaveBeenCalledWith("Не удалось обновить yt-dlp: PyPI недоступен")
  })
})
