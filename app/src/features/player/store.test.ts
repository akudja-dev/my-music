import { beforeEach, describe, expect, it } from "vitest"
import { type PlayerTrack, readStoredVolume, usePlayer } from "./store"

const track = (id: string): PlayerTrack => ({ id, src: `http://api.test/${id}`, title: `Song ${id}` })

beforeEach(() => {
  usePlayer.getState().stop()
})

describe("usePlayer", () => {
  it("тот же трек продолжает с места, другой начинается сначала", () => {
    const player = usePlayer.getState()
    player.play(track("a"))
    player.report({ position: 30, playing: false })
    player.play(track("a"))
    expect(usePlayer.getState()).toMatchObject({ playing: true, position: 30 })
    player.play(track("b"))
    expect(usePlayer.getState()).toMatchObject({ track: { id: "b" }, playing: true, position: 0 })
  })

  it("toggle без трека ничего не делает", () => {
    usePlayer.getState().toggle()
    expect(usePlayer.getState().playing).toBe(false)
  })

  it("перемотка ставит команду хосту, stop всё очищает", () => {
    usePlayer.getState().play(track("a"))
    usePlayer.getState().seek(-5)
    expect(usePlayer.getState()).toMatchObject({ seekTo: 0, position: 0 })
    usePlayer.getState().seek(42)
    expect(usePlayer.getState().seekTo).toBe(42)
    usePlayer.getState().stop()
    expect(usePlayer.getState()).toMatchObject({ track: null, playing: false, seekTo: null })
  })

  it("громкость в пределах 0..1, запоминается и переживает stop", () => {
    const player = usePlayer.getState()
    player.setVolume(1.4)
    expect(usePlayer.getState().volume).toBe(1)
    player.setVolume(0.3)
    expect(JSON.parse(localStorage.getItem("mymusic-volume") ?? "null")).toEqual({ volume: 0.3, muted: false })
    player.toggleMute()
    expect(usePlayer.getState().muted).toBe(true)
    player.setVolume(0.5)
    expect(usePlayer.getState()).toMatchObject({ volume: 0.5, muted: false })
    player.stop()
    expect(usePlayer.getState().volume).toBe(0.5)
  })

  it("без звука на нуле громкости: включение возвращает слышимый уровень", () => {
    const player = usePlayer.getState()
    player.setVolume(0)
    player.toggleMute()
    expect(usePlayer.getState()).toMatchObject({ muted: false, volume: 0.5 })
  })

  it("сохранённая громкость читается, мусор даёт полную", () => {
    localStorage.setItem("mymusic-volume", JSON.stringify({ volume: 0.25, muted: true }))
    expect(readStoredVolume()).toEqual({ volume: 0.25, muted: true })
    localStorage.setItem("mymusic-volume", "{oops")
    expect(readStoredVolume()).toEqual({ volume: 1, muted: false })
  })
})
