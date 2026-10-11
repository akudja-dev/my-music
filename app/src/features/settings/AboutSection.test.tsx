import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { makeHealth } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { AboutSection } from "./AboutSection"

describe("AboutSection", () => {
  it("версии и папка логов; в браузере логи не открыть", () => {
    mockApi({})
    const client = createTestClient()
    client.setQueryData(keys.health, makeHealth())
    renderWithProviders(<AboutSection />, client)
    expect(screen.getByText("версия 0.1.0")).toBeInTheDocument()
    expect(screen.getByText("2026.09.20")).toBeInTheDocument()
    expect(screen.getByText("yt-dlp-ejs 0.3.0")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть папку логов" })).toBeDisabled()
  })
})
