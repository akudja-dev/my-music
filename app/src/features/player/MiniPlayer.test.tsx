import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { MiniPlayer } from "./MiniPlayer"
import { usePlayer } from "./store"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  usePlayer.getState().stop()
  useNavigation.setState(initialNavigation, true)
})

describe("MiniPlayer", () => {
  it("без трека ничего не показывает", () => {
    const { container } = renderWithProviders(<MiniPlayer />)
    expect(container).toBeEmptyDOMElement()
  })

  it("показывает трек и управляет воспроизведением", async () => {
    usePlayer.getState().play({ id: "t", src: "x", title: "Song", subtitle: "Band" })
    renderWithProviders(<MiniPlayer />)
    expect(screen.getByText("Song")).toBeInTheDocument()
    expect(screen.getByText("Band")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Пауза" }))
    expect(usePlayer.getState().playing).toBe(false)
    await userEvent.click(screen.getByRole("button", { name: "Закрыть плеер" }))
    expect(usePlayer.getState().track).toBeNull()
  })

  it("в свёрнутом меню остаётся одна кнопка", async () => {
    useNavigation.setState({ sidebarCollapsed: true })
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    renderWithProviders(<MiniPlayer />)
    expect(screen.queryByText("Song")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Пауза: Song" }))
    expect(usePlayer.getState().playing).toBe(false)
  })

  it("громкость регулируется ползунком, звук выключается кнопкой", async () => {
    usePlayer.getState().setVolume(0.5)
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    renderWithProviders(<MiniPlayer />)
    const slider = screen.getByRole("slider", { name: "Громкость" })
    expect(slider).toHaveAttribute("aria-valuenow", "50")
    slider.focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(usePlayer.getState().volume).toBeCloseTo(0.51)
    await userEvent.click(screen.getByRole("button", { name: "Выключить звук" }))
    expect(usePlayer.getState().muted).toBe(true)
    expect(screen.getByRole("slider", { name: "Громкость" })).toHaveAttribute("aria-valuenow", "0")
    await userEvent.click(screen.getByRole("button", { name: "Включить звук" }))
    expect(usePlayer.getState().muted).toBe(false)
  })
})
