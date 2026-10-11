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
  it("тема, акцент и свёрнутое меню сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("radio", { name: "Тёмная" }))
    expect(document.documentElement).toHaveClass("dark")
    await userEvent.click(screen.getByRole("radio", { name: "Как в Windows" }))
    await userEvent.click(screen.getByRole("switch", { name: "Свёрнутое меню" }))
    expect(useNavigation.getState().sidebarCollapsed).toBe(true)
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { appearance: { theme: "dark" } },
        { appearance: { accent: "system" } },
        { appearance: { sidebar_collapsed: true } },
      ]),
    )
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: "Тёмная" })).toBeChecked())
  })
})
