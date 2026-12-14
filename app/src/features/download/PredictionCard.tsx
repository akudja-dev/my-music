import type { UseQueryResult } from "@tanstack/react-query"
import { CircleCheck, CircleHelp, ExternalLink, Inbox, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { releaseCoverUrl } from "@/api/client"
import type { Prediction } from "@/api/downloads"
import { CoverArt } from "@/components/common/CoverArt"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useT } from "@/i18n/useT"
import { FILES, countLabel, formatPercent } from "@/lib/format"
import { openUrl } from "@/lib/platform"
import { type PredictionTone, candidateMeta, predictionStatus } from "./prediction"
import { errorMessage } from "@/lib/errors"

const ICONS: Record<PredictionTone, LucideIcon> = { success: CircleCheck, warning: CircleHelp, muted: Inbox }

interface PredictionCardProps {
  query: UseQueryResult<Prediction>
  /** Прогноз ещё не запрашивали: для альбома он по кнопке. */
  idle?: boolean
  action?: ReactNode
}

/** «Как будет сохранено»: прогноз релиза, обложки и путей, подписанный как прогноз. */
export function PredictionCard({ query, idle = false, action }: PredictionCardProps) {
  const t = useT()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Как будет сохранено")}</CardTitle>
        <CardDescription>
          {t("Прогноз по MusicBrainz; окончательно решит организация после загрузки")}
        </CardDescription>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>
        {idle ? (
          <p className="text-small text-muted-foreground">
            {t("Проверка найдёт релиз и покажет, куда лягут файлы и какая будет обложка.")}
          </p>
        ) : query.isPending ? (
          <div aria-busy="true" aria-label={t("Ищу релиз")} className="grid grid-cols-1 gap-3">
            <Skeleton className="h-6 w-44 rounded-full" />
            <div className="flex items-center gap-3">
              <Skeleton className="size-14 rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          </div>
        ) : query.isError ? (
          <p role="alert" className="text-small text-destructive">
            {errorMessage(query.error, t("Прогноз не получился"))}
          </p>
        ) : (
          <PredictionBody prediction={query.data} />
        )}
      </CardContent>
    </Card>
  )
}

function PredictionBody({ prediction }: { prediction: Prediction }) {
  const t = useT()
  const status = predictionStatus(prediction.status)
  const match = prediction.match
  const paths = prediction.tracks.map((track) => track.target_relative)
  const musicbrainz = match?.musicbrainz_url ?? null
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={status.tone} icon={ICONS[status.tone]}>
          {status.label}
        </StatusBadge>
        <span className="text-small text-muted-foreground">{status.description}</span>
      </div>
      {match && (
        <div className="flex items-center gap-3">
          <CoverArt
            src={
              (match.release_id && releaseCoverUrl(match.release_id, match.artist, match.title)) ||
              prediction.cover_url
            }
            className="size-14"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{match.title}</p>
            <p className="truncate text-small text-muted-foreground">{candidateMeta(match)}</p>
            <p className="text-caption text-muted-foreground tabular-nums">
              {t("Совпадение {percent}", { percent: formatPercent(match.score) })}
            </p>
          </div>
          {musicbrainz && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("Открыть в MusicBrainz")}
              title={t("Открыть в MusicBrainz")}
              onClick={() => void openUrl(musicbrainz)}
            >
              <ExternalLink />
            </Button>
          )}
        </div>
      )}
      {paths.length > 0 && (
        <ul className="grid grid-cols-1 gap-1 rounded-lg bg-muted/60 p-2.5 font-mono text-caption">
          {paths.slice(0, 4).map((path) => (
            <li key={path} className="truncate" title={path}>
              {path}
            </li>
          ))}
          {paths.length > 4 && (
            <li className="text-muted-foreground">{t("и ещё {count}", { count: countLabel(paths.length - 4, FILES) })}</li>
          )}
        </ul>
      )}
    </div>
  )
}
