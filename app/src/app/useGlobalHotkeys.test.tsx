import { createEvent, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { usePlayer } from "@/features/player/store"
import { useNavigation } from "@/stores/navigation"
import { useGlobalHotkeys } from "./useGlobalHotkeys"

const initialNavigation = useNavigation.getState()

function Harness() {
  useGlobalHotkeys()
  return <button type="button">Скачать</button>
}

beforeEach(() => {
  usePlayer.getState().stop()
  useNavigation.setState(initialNavigation, true)
})

describe("useGlobalHotkeys", () => {
  it("пробел ставит превью на паузу и снова играет", () => {
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    render(<Harness />)
    fireEvent.keyDown(document.body, { code: "Space", key: " " })
    expect(usePlayer.getState().playing).toBe(false)
    fireEvent.keyDown(document.body, { code: "Space", key: " " })
    expect(usePlayer.getState().playing).toBe(true)
  })

  it("пробел на кнопке нажимает кнопку, а не плеер", () => {
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    render(<Harness />)
    const button = screen.getByRole("button", { name: "Скачать" })
    const event = createEvent.keyDown(button, { code: "Space", key: " " })
    fireEvent(button, event)
    expect(usePlayer.getState().playing).toBe(true)
    expect(event.defaultPrevented).toBe(false)
  })

  it("без трека пробел не перехватывается", () => {
    render(<Harness />)
    const event = createEvent.keyDown(document.body, { code: "Space", key: " " })
    fireEvent(document.body, event)
    expect(event.defaultPrevented).toBe(false)
  })

  it("Ctrl+2 открывает очередь", () => {
    render(<Harness />)
    fireEvent.keyDown(document.body, { code: "Digit2", key: "2", ctrlKey: true })
    expect(useNavigation.getState().section).toBe("queue")
  })
})
