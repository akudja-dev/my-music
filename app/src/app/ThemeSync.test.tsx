import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { mockApi } from "@/test/api"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { ThemeSync } from "./ThemeSync"

function setup(accent: Settings["appearance"]["accent"]) {
  mockApi({})
  const client = createTestClient()
  const settings = makeSettings()
  client.setQueryData(keys.settings, { ...settings, appearance: { ...settings.appearance, accent } })
  renderWithProviders(<ThemeSync />, client)
}

describe("ThemeSync", () => {
  it("выбранный цвет акцента уходит в data-accent", async () => {
    setup("mint")
    await vi.waitFor(() => expect(document.documentElement.dataset.accent).toBe("mint"))
  })

  it("розовый по умолчанию живёт в палитре: атрибута нет", () => {
    document.documentElement.dataset.accent = "mint"
    setup("brand")
    expect(document.documentElement.dataset.accent).toBeUndefined()
  })

  it("акцент Windows вне оболочки неизвестен: остаётся розовый", async () => {
    setup("system")
    await Promise.resolve()
    expect(document.documentElement.dataset.accent).toBeUndefined()
  })
})
