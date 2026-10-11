import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Tools } from "@/api/settings"
import type { Settings } from "@/api/types"
import { useToolsActivity } from "@/stores/toolsActivity"
import { mockApi } from "@/test/api"
import { makeRuntime, makeSettings, makeToolStatus, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { ToolsSection } from "./ToolsSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

function setup(tools: Tools = makeTools(), routes: Parameters<typeof mockApi>[0] = {}) {
  let current = makeSettings()
  const api = mockApi({
    "GET /api/tools": () => tools,
    "PUT /api/settings": ({ body }) => {
      const patch = body as { tools?: Partial<Settings["tools"]> }
      current = { ...current, tools: { ...current.tools, ...patch.tools } }
      return current
    },
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, current)
  client.setQueryData(keys.tools, tools)
  renderWithProviders(<ToolsSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

beforeEach(() => {
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe("ToolsSection", () => {
  it("программы: найдена или нет, откуда и версия; установка с ходом и ошибкой", async () => {
    const api = setup(makeTools(), { "POST /api/tools/fpcalc/install": () => ({ started: true }) })
    const ffmpeg = screen.getByRole("group", { name: "ffmpeg" })
    expect(within(ffmpeg).getByText("Найден")).toBeInTheDocument()
    expect(within(ffmpeg).getByText("версия 7.1 · найден в PATH · C:\\Tools\\ffmpeg.exe")).toBeInTheDocument()
    const fpcalc = screen.getByRole("group", { name: "fpcalc" })
    expect(within(fpcalc).getByText("Не найден")).toBeInTheDocument()
    await userEvent.click(within(fpcalc).getByRole("button", { name: "Установить" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/tools/fpcalc/install")).toBe(true))
    act(() =>
      useToolsActivity
        .getState()
        .onInstall({ name: "fpcalc", state: "downloading", done: 50, total: 100, status: null, message: null }),
    )
    expect(within(fpcalc).getByRole("progressbar", { name: "Установка fpcalc" })).toHaveAttribute("aria-valuenow", "50")
    expect(within(fpcalc).getByRole("button", { name: "Установить" })).toBeDisabled()
    act(() =>
      useToolsActivity
        .getState()
        .onInstall({ name: "fpcalc", state: "error", done: null, total: null, status: null, message: "нет сети" }),
    )
    expect(within(fpcalc).getByRole("button", { name: "Установить" })).toBeEnabled()
  })

  it("свой путь к программе и сброс", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("C:\\bin\\fpcalc.exe")
    const tools = makeTools({
      tools: [
        makeToolStatus({ source: "settings" }),
        makeToolStatus({ name: "fpcalc", found: false, path: null, version: null, source: null }),
      ],
    })
    const api = setup(tools)
    await userEvent.click(within(screen.getByRole("group", { name: "fpcalc" })).getByRole("button", { name: "Указать путь..." }))
    await vi.waitFor(() => expect(puts(api)).toHaveLength(1))
    await userEvent.click(within(screen.getByRole("group", { name: "ffmpeg" })).getByRole("button", { name: "Сбросить путь" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([{ tools: { fpcalc_path: "C:\\bin\\fpcalc.exe" } }, { tools: { ffmpeg_path: null } }]),
    )
    await vi.waitFor(() => expect(api.calls.some((call) => call.method === "GET" && call.path === "/api/tools")).toBe(true))
  })

  it("yt-dlp: проверка, обновление, ход и канал", async () => {
    const api = setup(makeTools(), {
      "POST /api/tools/ytdlp/check": () => ({ current: "2026.09.20", latest: "2026.10.05", available: true, channel: "stable" }),
      "POST /api/tools/ytdlp/update": () => ({ started: true }),
    })
    expect(screen.getByText("Обновления ещё не проверялись")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Проверить обновления" }))
    expect(await screen.findByText("Доступна версия 2026.10.05")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Обновить до 2026.10.05" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/tools/ytdlp/update")).toBe(true))
    act(() => useToolsActivity.getState().onYtdlp({ state: "started", message: null, versions: null, restart_required: null }))
    expect(screen.getByText("Скачиваю новую версию...")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Nightly" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ tools: { ytdlp_channel: "nightly" } }]))
  })

  it("новая версия ждёт перезапуска сервиса, в том числе после перезагрузки интерфейса", () => {
    setup(makeTools({ ytdlp: makeRuntime({ pending_restart: true, installed: "2026.10.05" }) }))
    expect(screen.getByText("Новая версия установлена. Она заработает после перезапуска сервиса")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Проверить обновления" })).not.toBeInTheDocument()
  })
})
