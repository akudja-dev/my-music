import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { renderWithProviders } from "@/test/render"
import { LinkInput } from "./LinkInput"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState(initial, true)
})

describe("LinkInput", () => {
  it("ссылка открывается по Enter", async () => {
    renderWithProviders(<LinkInput />)
    await userEvent.type(screen.getByLabelText("Ссылка или поисковый запрос"), "https://youtu.be/abc{Enter}")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/abc" })
  })

  it("подпись кнопки зависит от ввода, Shift+Enter переносит строку", async () => {
    renderWithProviders(<LinkInput />)
    const field = screen.getByLabelText("Ссылка или поисковый запрос")
    expect(screen.getByRole("button", { name: "Найти" })).toBeDisabled()
    await userEvent.type(field, "pink floyd")
    expect(screen.getByRole("button", { name: "Найти" })).toBeEnabled()
    await userEvent.clear(field)
    await userEvent.type(field, "https://youtu.be/a{Shift>}{Enter}{/Shift}https://youtu.be/b")
    expect(screen.getByRole("button", { name: "Открыть 2" })).toBeInTheDocument()
    expect(currentView(useDownload.getState()).kind).toBe("home")
  })
})
