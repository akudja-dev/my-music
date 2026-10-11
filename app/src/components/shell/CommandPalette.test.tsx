import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { CommandPalette } from "./CommandPalette"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("CommandPalette", () => {
  it("команды организации открывают нужную вкладку", async () => {
    useNavigation.setState({ paletteOpen: true })
    renderWithProviders(<CommandPalette />)
    await userEvent.click(screen.getByRole("option", { name: "Входящие" }))
    expect(useNavigation.getState()).toMatchObject({
      section: "organize",
      paletteOpen: false,
      tabs: { organize: "inbox" },
    })
  })

  it("«Разобрать папку» открывает разбор", async () => {
    useNavigation.setState({ paletteOpen: true })
    renderWithProviders(<CommandPalette />)
    await userEvent.click(screen.getByRole("option", { name: "Разобрать папку" }))
    expect(useNavigation.getState()).toMatchObject({ section: "organize", tabs: { organize: "runs" } })
  })

  it("«Ключи API» открывает раздел ключей в настройках", async () => {
    useNavigation.setState({ paletteOpen: true })
    renderWithProviders(<CommandPalette />)
    await userEvent.click(screen.getByRole("option", { name: "Ключи API" }))
    expect(useNavigation.getState()).toMatchObject({ section: "settings", paletteOpen: false, tabs: { settings: "keys" } })
  })
})
