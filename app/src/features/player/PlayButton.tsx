import { Pause, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import type { PlayerTrack } from "./store"
import { usePlayback } from "./usePlayback"

const SIZES = { sm: "size-7", md: "size-10", lg: "size-12" } as const
const ICONS = { sm: "size-3.5", md: "size-4", lg: "size-5" } as const

interface PlayButtonProps {
  track: PlayerTrack | null
  size?: keyof typeof SIZES
  className?: string
}

/** Круглая кнопка прослушивания; подпись и иконка показывают текущее состояние. */
export function PlayButton({ track, size = "md", className }: PlayButtonProps) {
  const t = useT()
  const { isPlaying, toggle } = usePlayback(track)
  const label = isPlaying ? t("Пауза") : t("Слушать")
  return (
    <Button
      type="button"
      aria-label={track ? `${label}: ${track.title}` : label}
      title={label}
      disabled={!track}
      onClick={(event) => {
        event.stopPropagation()
        toggle()
      }}
      className={cn("rounded-full p-0 shadow-lg", SIZES[size], className)}
    >
      {isPlaying ? (
        <Pause className={cn(ICONS[size], "fill-current")} />
      ) : (
        <Play className={cn(ICONS[size], "translate-x-px fill-current")} />
      )}
    </Button>
  )
}
