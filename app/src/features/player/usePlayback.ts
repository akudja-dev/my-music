import { type PlayerTrack, usePlayer } from "./store"

/** Прослушивание конкретного трека: играет ли он сейчас и переключатель. */
export function usePlayback(track: PlayerTrack | null) {
  const currentId = usePlayer((state) => state.track?.id ?? null)
  const playing = usePlayer((state) => state.playing)
  const isCurrent = track !== null && currentId === track.id
  const toggle = () => {
    if (!track) return
    const player = usePlayer.getState()
    if (isCurrent) player.toggle()
    else player.play(track)
  }
  return { isCurrent, isPlaying: isCurrent && playing, toggle }
}
