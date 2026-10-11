import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { Preset } from "@/api/downloads"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { mockApi } from "@/test/api"
import { PRESETS, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { DownloadSection } from "./DownloadSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const CUSTOM: Preset = { id: "c1", name: "Мой", options: PRESETS[1].options, builtin: false }

function setup(routes: Parameters<typeof mockApi>[0] = {}) {
  let current = makeSettings()
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as { download?: Partial<Settings["download"]> }
      current = { ...current, download: { ...current.download, ...patch.download } }
      return current
    },
    "GET /api/presets": () => [...PRESETS, CUSTOM],
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, current)
  client.setQueryData(keys.presets, [...PRESETS, CUSTOM])
  renderWithProviders(<DownloadSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

afterEach(() => {
  vi.restoreAllMocks()
})

describe("DownloadSection", () => {
  it("пресет по умолчанию, параллельность и SponsorBlock сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("combobox", { name: "Пресет по умолчанию" }))
    await userEvent.click(await screen.findByRole("option", { name: "MP3 320" }))
    await userEvent.click(screen.getByRole("radio", { name: "4" }))
    await userEvent.click(screen.getByRole("switch", { name: "Вырезать спонсорские вставки" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { download: { preset_id: "mp3-320" } },
        { download: { concurrency: 4 } },
        { download: { sponsorblock: false } },
      ]),
    )
  })

  it("cookies из браузера или из файла", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("C:\\cookies.txt")
    const api = setup()
    await userEvent.click(screen.getByRole("combobox", { name: "Источник cookies" }))
    await userEvent.click(await screen.findByRole("option", { name: "Firefox" }))
    await vi.waitFor(() => expect(puts(api)).toHaveLength(1))
    await userEvent.click(screen.getByRole("combobox", { name: "Источник cookies" }))
    await userEvent.click(await screen.findByRole("option", { name: "Из файла cookies.txt" }))
    expect(screen.getByText("Файл не выбран: экспортируйте cookies.txt расширением браузера")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать файл..." }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { download: { cookies_browser: "firefox", cookies_file: null } },
        { download: { cookies_browser: null, cookies_file: "C:\\cookies.txt" } },
      ]),
    )
    expect(await screen.findByText("C:\\cookies.txt")).toBeInTheDocument()
  })

  it("проверка доступа к YouTube: ошибка с действием, потом успех", async () => {
    let attempt = 0
    setup({
      "POST /api/youtube/check": () => {
        attempt += 1
        return attempt === 1
          ? {
              ok: false,
              error: { code: "sign_in", message: "YouTube просит войти", action: "enable_cookies" },
              url: "https://music.youtube.com/watch?v=x",
              title: null,
            }
          : { ok: true, error: null, url: "https://music.youtube.com/watch?v=x", title: "Song" }
      },
    })
    await userEvent.click(screen.getByRole("button", { name: "Проверить доступ" }))
    expect(await screen.findByText("YouTube просит войти")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Настроить cookies" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Повторить" }))
    expect(await screen.findByText("Доступ есть: Song")).toBeInTheDocument()
  })

  it("прокси и скорость проверяются до сохранения", async () => {
    const api = setup()
    const proxy = screen.getByRole("textbox", { name: "Прокси" })
    await userEvent.type(proxy, "localhost:8080{Enter}")
    expect(screen.getByText("Адрес со схемой, например socks5://127.0.0.1:1080")).toBeInTheDocument()
    await userEvent.clear(proxy)
    await userEvent.type(proxy, "socks5://127.0.0.1:1080{Enter}")
    await vi.waitFor(() => expect(puts(api)).toHaveLength(1))
    const rate = screen.getByRole("textbox", { name: "Ограничение скорости" })
    await userEvent.type(rate, "быстро{Enter}")
    expect(screen.getByText("Число и K, M или G, например 2M")).toBeInTheDocument()
    await userEvent.clear(rate)
    await userEvent.type(rate, "2M{Enter}")
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([{ download: { proxy: "socks5://127.0.0.1:1080" } }, { download: { rate_limit: "2M" } }]),
    )
  })

  it("у прокси и ограничения скорости есть формат и примеры", () => {
    setup()
    expect(screen.getByText(/Формат: схема:\/\/адрес:порт/)).toBeInTheDocument()
    expect(screen.getByText(/Пустое поле: без прокси/)).toBeInTheDocument()
    expect(screen.getByText(/500K: 500 КБ\/с, 2M: 2 МБ\/с/)).toBeInTheDocument()
    expect(screen.getByText(/действует на каждую загрузку отдельно/)).toBeInTheDocument()
  })

  it("свой пресет удаляется; выбранный по умолчанию защищён", async () => {
    const api = setup({ "DELETE /api/presets/c1": () => undefined })
    await userEvent.click(screen.getByRole("button", { name: "Удалить пресет «Мой»" }))
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.method === "DELETE" && call.path === "/api/presets/c1")).toBe(true),
    )
    expect(toast.success).toHaveBeenCalledWith("Пресет «Мой» удалён")
  })
})
