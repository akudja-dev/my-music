import { Slider } from "@/components/ui/slider"
import { useT } from "@/i18n/useT"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"
import { usePlayer } from "./store"

/** Полоса прослушивания текущего трека с перемоткой; для другого трека пусто. */
export function PlayerProgress({ trackId, className }: { trackId: string; className?: string }) {
  const t = useT()
  const current = usePlayer((state) => state.track?.id === trackId)
  const position = usePlayer((state) => state.position)
  const duration = usePlayer((state) => state.duration)
  if (!current) return null
  return (
    <div className={cn("flex items-center gap-3 text-caption tabular-nums text-muted-foreground", className)}>
      <span className="w-10 text-right">{formatDuration(position)}</span>
      <Slider
        aria-label={t("Позиция прослушивания")}
        value={[Math.min(position, duration || 0)]}
        max={duration || 1}
        step={1}
        onValueChange={([value]) => usePlayer.getState().seek(value)}
        className="flex-1"
      />
      <span className="w-10">{formatDuration(duration)}</span>
    </div>
  )
}
