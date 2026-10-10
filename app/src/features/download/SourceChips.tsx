import { Badge } from "@/components/ui/badge"

const SOURCES = ["YouTube", "YouTube Music", "SoundCloud", "Bandcamp", "VK"] as const

/** Чипы поддерживаемых источников под полем ввода. */
export function SourceChips() {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="text-small text-muted-foreground">Работает с</span>
      {SOURCES.map((source) => (
        <Badge key={source} variant="outline" className="font-normal">
          {source}
        </Badge>
      ))}
      <span className="text-small text-muted-foreground">и сотнями других сайтов, которые знает yt-dlp</span>
    </div>
  )
}
