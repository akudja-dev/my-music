import { create } from "zustand"

export interface PlayerTrack {
  id: string
  src: string
  title: string
  subtitle?: string | null
  cover?: string | null
}

interface PlayerState {
  track: PlayerTrack | null
  playing: boolean
  position: number
  duration: number
  /** Команда хосту: перемотать на секунду; хост сбрасывает её после выполнения. */
  seekTo: number | null
  play: (track: PlayerTrack) => void
  toggle: () => void
  pause: () => void
  stop: () => void
  seek: (seconds: number) => void
  report: (patch: Partial<Pick<PlayerState, "playing" | "position" | "duration" | "seekTo">>) => void
}

/** Состояние прослушивания: одно на приложение, звук в PlayerHost. */
export const usePlayer = create<PlayerState>()((set, get) => ({
  track: null,
  playing: false,
  position: 0,
  duration: 0,
  seekTo: null,
  play: (track) => {
    if (get().track?.id === track.id) set({ playing: true })
    else set({ track, playing: true, position: 0, duration: 0, seekTo: null })
  },
  toggle: () => {
    if (get().track) set((state) => ({ playing: !state.playing }))
  },
  pause: () => set({ playing: false }),
  stop: () => set({ track: null, playing: false, position: 0, duration: 0, seekTo: null }),
  seek: (seconds) => {
    const target = Math.max(0, seconds)
    set({ seekTo: target, position: target })
  },
  report: (patch) => set(patch),
}))
