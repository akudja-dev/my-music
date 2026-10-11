import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { PRESETS, makeHealth, makeSettings, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { SettingsPage } from "./SettingsPage"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const initialNavigation = useNavigation.getState()

function setup() {
  mockApi({
    "POST /api/library/preview": () => ({ examples: [], problems: [] }),
    "GET /api/secrets/env-candidate": () => ({ path: null }),
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.secrets, { lastfm_api_key: false, acoustid_api_key: false })
  client.setQueryData(keys.tools, makeTools())
  client.setQueryData(keys.health, makeHealth())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<SettingsPage />, client)
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("SettingsPage", () => {
  it("разделы слева, по умолчанию библиотека, выбор запоминается", async () => {
    setup()
    const nav = screen.getByRole("navigation", { name: "Разделы настроек" })
    expect(within(nav).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Библиотека",
      "Загрузка",
      "Организация",
      "Ключи",
      "Инструменты",
      "Оформление",
      "О программе",
    ])
    expect(within(nav).getByRole("button", { name: "Библиотека" })).toHaveAttribute("aria-current", "page")
    expect(screen.getByRole("heading", { level: 2, name: "Библиотека" })).toBeInTheDocument()
    await userEvent.click(within(nav).getByRole("button", { name: "Ключи" }))
    expect(screen.getByRole("heading", { level: 2, name: "Ключи" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "Ключи API" })).toBeInTheDocument()
    expect(useNavigation.getState().tabs.settings).toBe("keys")
  })

  it("в разделах из одной карточки заголовок раздела не повторяется", async () => {
    setup()
    const nav = screen.getByRole("navigation", { name: "Разделы настроек" })
    for (const name of ["Оформление", "О программе"]) {
      await userEvent.click(within(nav).getByRole("button", { name }))
      expect(screen.getAllByRole("heading", { name })).toHaveLength(1)
    }
  })

  it("переход из ошибки открывает нужный раздел", () => {
    useNavigation.setState({ section: "settings", tabs: { settings: "tools" } })
    setup()
    expect(screen.getByRole("heading", { level: 2, name: "Инструменты" })).toBeInTheDocument()
    expect(screen.getByRole("region", { name: "yt-dlp" })).toBeInTheDocument()
  })
})
