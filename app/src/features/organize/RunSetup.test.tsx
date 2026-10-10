import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { RunSetup } from "./RunSetup"

function setup(root: string | null = "C:\\Music") {
  const onStart = vi.fn()
  const client = createTestClient()
  const settings = makeSettings()
  client.setQueryData(keys.settings, { ...settings, library: { ...settings.library, root } })
  renderWithProviders(<RunSetup pending={false} onStart={onStart} />, client)
  return onStart
}

describe("RunSetup", () => {
  it("по умолчанию вся библиотека; папка, режим и источники уходят в запрос", async () => {
    const onStart = setup()
    expect(screen.getByRole("radio", { name: "Вся библиотека" })).toBeChecked()
    expect(screen.getByText("C:\\Music\\_inbox")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Входящие" }))
    await userEvent.click(screen.getByRole("radio", { name: "Только имена" }))
    expect(screen.getByText(/Без сети/)).toBeInTheDocument()
    expect(screen.getByRole("switch", { name: "Обложки" })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: "Начать разбор" }))
    expect(onStart).toHaveBeenCalledWith({
      root: "C:\\Music\\_inbox",
      mode: "rename_only",
      covers: true,
      lastfm: true,
      fingerprint: true,
    })
  })

  it("без библиотеки разбирается выбранная папка", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("D:\\Old")
    const onStart = setup(null)
    expect(screen.getByRole("radio", { name: "Вся библиотека" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Начать разбор" })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать..." }))
    await userEvent.click(screen.getByRole("switch", { name: "Обложки" }))
    await userEvent.click(screen.getByRole("button", { name: "Начать разбор" }))
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ root: "D:\\Old", mode: "normal", covers: false }))
  })
})
