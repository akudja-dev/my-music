import { beforeEach, describe, expect, it } from "vitest"
import { installProgress, installing, useToolsActivity } from "./toolsActivity"

beforeEach(() => {
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

describe("useToolsActivity", () => {
  it("ход установки и доля скачанного", () => {
    const { onInstall } = useToolsActivity.getState()
    onInstall({ name: "fpcalc", state: "started", done: null, total: null, status: null, message: null })
    expect(installing(useToolsActivity.getState().installs.fpcalc)).toBe(true)
    expect(installProgress(useToolsActivity.getState().installs.fpcalc)).toBeNull()
    onInstall({ name: "fpcalc", state: "downloading", done: 25, total: 100, status: null, message: null })
    expect(installProgress(useToolsActivity.getState().installs.fpcalc)).toBe(0.25)
    onInstall({ name: "fpcalc", state: "error", done: null, total: null, status: null, message: "нет сети" })
    expect(installing(useToolsActivity.getState().installs.fpcalc)).toBe(false)
    expect(installing(undefined)).toBe(false)
  })

  it("обновление yt-dlp: ход виден, итог очищает его", () => {
    const { onYtdlp } = useToolsActivity.getState()
    onYtdlp({ state: "started", message: null, versions: null, restart_required: null })
    expect(useToolsActivity.getState().ytdlp?.state).toBe("started")
    onYtdlp({ state: "done", message: null, versions: { "yt-dlp": "2026.10.05" }, restart_required: true })
    expect(useToolsActivity.getState().ytdlp).toBeNull()
  })
})
