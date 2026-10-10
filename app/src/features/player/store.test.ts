import { beforeEach, describe, expect, it } from "vitest"
import { type PlayerTrack, usePlayer } from "./store"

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
})
