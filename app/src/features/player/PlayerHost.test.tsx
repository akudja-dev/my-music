import { act, render } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { PlayerHost } from "./PlayerHost"
import { usePlayer } from "./store"

beforeEach(() => {
  usePlayer.getState().stop()
})

describe("PlayerHost", () => {
  it("ставит источник, играет и ставит на паузу", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().play({ id: "t1", src: "http://api.test/a.mp3", title: "Song" }))
    expect(audio.getAttribute("src")).toBe("http://api.test/a.mp3")
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
    act(() => usePlayer.getState().pause())
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
  })

  it("выполняет перемотку и сбрасывает команду", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().play({ id: "t1", src: "http://api.test/a.mp3", title: "Song" }))
    act(() => usePlayer.getState().seek(42))
    expect(audio.currentTime).toBe(42)
    expect(usePlayer.getState().seekTo).toBeNull()
  })

  it("сообщает позицию и длительность", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().play({ id: "t1", src: "http://api.test/a.mp3", title: "Song" }))
    audio.currentTime = 12
    act(() => {
      audio.dispatchEvent(new Event("timeupdate"))
    })
    expect(usePlayer.getState().position).toBe(12)
  })

  it("громкость и «без звука» доходят до <audio>", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().setVolume(0.4))
    expect(audio.volume).toBeCloseTo(0.4)
    act(() => usePlayer.getState().toggleMute())
    expect(audio.muted).toBe(true)
  })
})
