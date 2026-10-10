import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { AppShell } from "./AppShell"

const initial = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initial, true)
})

describe("AppShell", () => {
  it("открывается на загрузке и переключает разделы из меню", async () => {
    renderWithProviders(<AppShell />)
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Палитра команд" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Очередь" }))
    expect(screen.getByRole("heading", { name: "Очередь" })).toBeInTheDocument()
  })

  it("кнопка в заголовке открывает палитру команд", async () => {
    renderWithProviders(<AppShell />)
    await userEvent.click(screen.getByRole("button", { name: /Поиск и команды/ }))
    expect(useNavigation.getState().paletteOpen).toBe(true)
    expect(await screen.findByPlaceholderText("Раздел или команда...")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Палитра команд" })).toBeInTheDocument()
  })
})
