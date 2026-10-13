import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { AppearanceSection } from "./AppearanceSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function setup() {
  let current = makeSettings()
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as { appearance?: Partial<Settings["appearance"]> }
      current = { ...current, appearance: { ...current.appearance, ...patch.appearance } }
      return current
    },
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  renderWithProviders(<AppearanceSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

beforeEach(() => {
  useNavigation.setState({ sidebarCollapsed: false })
})

describe("AppearanceSection", () => {
  it("акцентный цвет и свёрнутое меню сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("radio", { name: "Мятный" }))
    await userEvent.click(screen.getByRole("switch", { name: "Свёрнутое меню" }))
    expect(useNavigation.getState().sidebarCollapsed).toBe(true)
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([{ appearance: { accent: "mint" } }, { appearance: { sidebar_collapsed: true } }]),
    )
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: "Мятный" })).toBeChecked())
  })

  it("шесть цветов и акцент Windows на месте", () => {
    setup()
    for (const name of ["Розовый", "Небесный", "Мятный", "Лавандовый", "Персиковый", "Золотистый", "Как в Windows"]) {
      expect(screen.getByRole("radio", { name })).toBeInTheDocument()
    }
  })

  it("переключателя темы нет: тема одна", () => {
    setup()
    expect(screen.queryByRole("radio", { name: "Тёмная" })).not.toBeInTheDocument()
    expect(screen.queryByRole("radio", { name: "Светлая" })).not.toBeInTheDocument()
    expect(screen.queryByText("Тема")).not.toBeInTheDocument()
  })
})
