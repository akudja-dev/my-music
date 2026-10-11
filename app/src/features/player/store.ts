import { create } from "zustand"

export interface PlayerTrack {
  id: string
  src: string
  title: string
  subtitle?: string | null
  cover?: string | null
}

const VOLUME_KEY = "mymusic-volume"

interface StoredVolume {
  volume: number
  muted: boolean
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** Громкость прошлого сеанса; без сохранённой или при мусоре полная. */
export function readStoredVolume(): StoredVolume {
  try {
    const raw = JSON.parse(localStorage.getItem(VOLUME_KEY) ?? "null") as Partial<StoredVolume> | null
    const volume = typeof raw?.volume === "number" && Number.isFinite(raw.volume) ? clamp(raw.volume) : 1
    return { volume, muted: raw?.muted === true }
  } catch {
    return { volume: 1, muted: false }
  }
}

function remember(stored: StoredVolume): void {
  try {
    localStorage.setItem(VOLUME_KEY, JSON.stringify(stored))
  } catch {
    // Без хранилища громкость просто не переживёт перезапуск.
  }
}

interface PlayerState {
  track: PlayerTrack | null
  playing: boolean
  position: number
  duration: number
  /** Громкость 0..1 и «без звука»; одни на всё приложение и помнятся между запусками. */
  volume: number
  muted: boolean
  /** Команда хосту: перемотать на секунду; хост сбрасывает её после выполнения. */
  seekTo: number | null
  play: (track: PlayerTrack) => void
  toggle: () => void
  pause: () => void
  stop: () => void
  seek: (seconds: number) => void
  report: (patch: Partial<Pick<PlayerState, "playing" | "position" | "duration" | "seekTo">>) => void
  setVolume: (volume: number) => void
  toggleMute: () => void
}

/** Состояние прослушивания: одно на приложение, звук в PlayerHost. */
export const usePlayer = create<PlayerState>()((set, get) => ({
  track: null,
  playing: false,
  position: 0,
  duration: 0,
  seekTo: null,
  ...readStoredVolume(),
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
  setVolume: (value) => {
    const next = { volume: clamp(value), muted: false }
    remember(next)
    set(next)
  },
  toggleMute: () => {
    const { volume, muted } = get()
    // Включить звук на нулевой громкости бессмысленно: возвращается слышимый уровень.
    const next = muted || volume === 0 ? { volume: volume === 0 ? 0.5 : volume, muted: false } : { volume, muted: true }
    remember(next)
    set(next)
  },
}))
