import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { useT } from "@/i18n/useT"
import { usePlayer } from "./store"

/** Единственный <audio> приложения: выполняет команды стора и сообщает ему позицию. */
export function PlayerHost() {
  const t = useT()
  const audio = useRef<HTMLAudioElement>(null)
  const track = usePlayer((state) => state.track)
  const playing = usePlayer((state) => state.playing)
  const seekTo = usePlayer((state) => state.seekTo)
  const volume = usePlayer((state) => state.volume)
  const muted = usePlayer((state) => state.muted)

  useEffect(() => {
    const element = audio.current
    if (!element) return
    if (!track) {
      element.pause()
      element.removeAttribute("src")
      delete element.dataset.trackId
      element.load()
      return
    }
    if (element.dataset.trackId !== track.id) {
      element.dataset.trackId = track.id
      element.src = track.src
    }
  }, [track])

  useEffect(() => {
    const element = audio.current
    if (!element || !track) return
    if (playing) {
      void Promise.resolve(element.play()).catch(() => usePlayer.getState().report({ playing: false }))
    } else {
      element.pause()
    }
  }, [playing, track])

  useEffect(() => {
    const element = audio.current
    if (!element || seekTo === null) return
    element.currentTime = seekTo
    usePlayer.getState().report({ seekTo: null })
  }, [seekTo])

  useEffect(() => {
    const element = audio.current
    if (!element) return
    element.volume = volume
    element.muted = muted
  }, [volume, muted])

  return (
    <audio
      ref={audio}
      preload="metadata"
      className="hidden"
      onTimeUpdate={(event) => usePlayer.getState().report({ position: event.currentTarget.currentTime })}
      onDurationChange={(event) => {
        const value = event.currentTarget.duration
        usePlayer.getState().report({ duration: Number.isFinite(value) ? value : 0 })
      }}
      onEnded={() => usePlayer.getState().report({ playing: false, position: 0 })}
      onError={() => {
        if (!usePlayer.getState().track) return
        toast.error(t("Не удалось воспроизвести: превью устарело или сервис недоступен"))
        usePlayer.getState().report({ playing: false })
      }}
    />
  )
}
