import { Badge } from "@/components/ui/badge"
import { useT } from "@/i18n/useT"

const SOURCES = ["YouTube", "YouTube Music", "SoundCloud", "Bandcamp", "VK"] as const

/** Чипы поддерживаемых источников под полем ввода. */
export function SourceChips() {
  const t = useT()
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="text-small text-muted-foreground">{t("Работает с")}</span>
      {SOURCES.map((source) => (
        <Badge key={source} variant="outline" className="font-normal">
          {source}
        </Badge>
      ))}
      <span className="text-small text-muted-foreground">{t("и сотнями других сайтов, которые знает yt-dlp")}</span>
    </div>
  )
}
