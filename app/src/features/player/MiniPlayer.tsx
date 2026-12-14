import { Pause, Play, Volume1, Volume2, VolumeX, X } from "lucide-react"
import { CoverArt } from "@/components/common/CoverArt"
import { ProgressBar } from "@/components/common/ProgressBar"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { usePlayer } from "./store"

/** Мини-плеер в подвале бокового меню, пока что-то играет или стоит на паузе. */
export function MiniPlayer() {
  const t = useT()
  const track = usePlayer((state) => state.track)
  const playing = usePlayer((state) => state.playing)
  const position = usePlayer((state) => state.position)
  const duration = usePlayer((state) => state.duration)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  if (!track) return null
  const { toggle, stop } = usePlayer.getState()
  const label = playing ? t("Пауза") : t("Играть")

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`${label}: ${track.title}`}
            onClick={toggle}
            className="relative mx-auto mb-1 size-10 shrink-0 overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <CoverArt src={track.cover} className="size-full" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
              {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{track.title}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <section aria-label={t("Прослушивание")} className="mb-1 rounded-lg border border-border bg-card p-2 animate-rise-in">
      <div className="flex items-center gap-2.5">
        <CoverArt src={track.cover} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-small font-medium">{track.title}</p>
          {track.subtitle && <p className="truncate text-caption text-muted-foreground">{track.subtitle}</p>}
        </div>
        <Button size="icon-sm" variant="ghost" aria-label={label} title={label} onClick={toggle}>
          {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label={t("Закрыть плеер")} title={t("Закрыть плеер")} onClick={stop}>
          <X />
        </Button>
      </div>
      <ProgressBar value={duration ? position / duration : 0} label={t("Позиция")} className="mt-2" />
      <VolumeControl />
    </section>
  )
}

/** Громкость: кнопка «без звука» и ползунок; уровень общий для всех прослушиваний. */
function VolumeControl() {
  const t = useT()
  const volume = usePlayer((state) => state.volume)
  const muted = usePlayer((state) => state.muted)
  const { setVolume, toggleMute } = usePlayer.getState()
  const level = muted ? 0 : volume
  const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2
  const label = level === 0 ? t("Включить звук") : t("Выключить звук")
  return (
    <div className="mt-1.5 flex items-center gap-1.5">
      <Button size="icon-xs" variant="ghost" aria-label={label} title={label} onClick={toggleMute}>
        <Icon />
      </Button>
      <Slider
        aria-label={t("Громкость")}
        className="flex-1"
        min={0}
        max={100}
        step={1}
        value={[Math.round(level * 100)]}
        onValueChange={([next]) => setVolume(next / 100)}
      />
    </div>
  )
}
