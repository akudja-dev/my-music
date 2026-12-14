import { useId } from "react"
import type { Chapter } from "@/api/downloads"
import { SettingRow } from "@/components/common/SettingRow"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { useT } from "@/i18n/useT"
import { CHAPTERS, countLabel, formatDuration } from "@/lib/format"

interface ChaptersCardProps {
  chapters: readonly Chapter[]
  split: boolean
  onSplitChange: (split: boolean) => void
}

/** Главы видео и предложение разбить его на треки. */
export function ChaptersCard({ chapters, split, onSplitChange }: ChaptersCardProps) {
  const t = useT()
  const switchId = useId()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Главы")}</CardTitle>
        <CardDescription>{t("{count} в видео", { count: countLabel(chapters.length, CHAPTERS) })}</CardDescription>
      </CardHeader>
      <CardContent>
        <SettingRow
          title={t("Разбить на треки по главам")}
          description={t("Номер главы станет номером трека, название видео альбомом")}
          htmlFor={switchId}
        >
          <Switch id={switchId} checked={split} onCheckedChange={onSplitChange} />
        </SettingRow>
        <ol className="mt-3 max-h-56 overflow-y-auto rounded-lg bg-muted/50 p-2 text-small">
          {chapters.map((chapter, index) => (
            <li key={`${chapter.start}-${index}`} className="flex gap-3 rounded px-1.5 py-1">
              <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{formatDuration(chapter.start)}</span>
              <span className="min-w-0 truncate">{chapter.title}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
