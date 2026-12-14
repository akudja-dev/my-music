import { type UseQueryResult, useQueries } from "@tanstack/react-query"
import { CircleCheck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { collectionCheckQuery } from "@/api/collection"
import { type JobMode, type ProbeResult, probeQuery, useCreateJob } from "@/api/downloads"
import { useBackendReady, useSettings } from "@/api/queries"
import { CoverArt } from "@/components/common/CoverArt"
import { PageHeader } from "@/components/common/PageHeader"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useT } from "@/i18n/useT"
import { JOBS, TRACKS, countLabel, formatDuration } from "@/lib/format"
import { displayUrl } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { DownloadBar } from "./DownloadBar"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { describeOutcome, downloadSteps } from "./outcome"
import { defaultSelection } from "./selection"
import { MAX_BATCH, useDownload } from "./store"
import { errorMessage } from "@/lib/errors"

interface BatchPreviewProps {
  urls: string[]
  dropped: number
}

/** Несколько ссылок сразу: каждая пробуется отдельно, битые не мешают остальным. */
export function BatchPreview({ urls, dropped }: BatchPreviewProps) {
  const t = useT()
  const ready = useBackendReady()
  const probes = useQueries({ queries: urls.map((url) => probeQuery(url, ready)) })
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)
  const [busy, setBusy] = useState(false)
  const collection = Boolean(useSettings().data?.library.collection)

  const opened = probes.flatMap((query) => (query.data ? [query.data] : []))
  // Треки, которые уже есть в медиатеке, в задание не попадают.
  const checks = useQueries({
    queries: opened.map((probe) =>
      collectionCheckQuery({ probe_id: probe.probe_id, mode: modeOf(probe) }, ready && collection),
    ),
  })
  const duplicates = new Map(
    opened.map((probe, index) => [
      probe.probe_id,
      new Set(checks[index]?.data?.duplicates.map((duplicate) => duplicate.entry_id) ?? []),
    ]),
  )
  const plans = opened
    .map((probe) => ({
      probe,
      entryIds: [...defaultSelection(probe.entries)].filter((id) => !duplicates.get(probe.probe_id)?.has(id)),
    }))
    .filter((plan) => plan.entryIds.length > 0)
  const outcome = describeOutcome(download.options, null)

  const start = async () => {
    setBusy(true)
    let created = 0
    for (const { probe, entryIds } of plans) {
      try {
        await createJob.mutateAsync({
          probe_id: probe.probe_id,
          entry_ids: entryIds,
          mode: modeOf(probe),
          options: download.options,
        })
        created += 1
      } catch (error) {
        toast.error(
          t("«{title}»: {error}", {
            title: probe.title,
            error: errorMessage(error, t("не поставлено в очередь")),
          }),
        )
      }
    }
    setBusy(false)
    if (created) {
      toast.success(t("В очереди {count}", { count: countLabel(created, JOBS) }), {
        action: { label: t("Открыть очередь"), onClick: () => navigate("queue") },
      })
      reset()
    }
  }

  return (
    <div className="animate-rise-in">
      <PageHeader
        title={t("Несколько ссылок")}
        description={t("Каждая ссылка станет отдельным заданием с общими опциями.")}
      />
      {dropped > 0 && (
        <p className="mb-3 text-small text-warning">
          {t("Открыты первые {max} ссылок, ещё {dropped} пропущено: добавьте их следующим заходом.", {
            max: MAX_BATCH,
            dropped,
          })}
        </p>
      )}
      <ul className="overflow-hidden rounded-xl border border-border bg-card">
        {urls.map((url, index) => (
          <BatchRow
            key={url}
            url={url}
            query={probes[index]}
            duplicates={probes[index].data ? (duplicates.get(probes[index].data.probe_id)?.size ?? 0) : 0}
          />
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <OptionsCard state={download} formats={[]} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize)}
        label={t("Скачать всё ({count})", { count: plans.length })}
        disabled={!plans.length}
        busy={busy}
        onDownload={() => void start()}
      />
    </div>
  )
}

function modeOf(probe: ProbeResult): JobMode {
  return probe.is_album ? "album" : "tracks"
}

interface BatchRowProps {
  url: string
  query: UseQueryResult<ProbeResult>
  /** Сколько треков ссылки уже есть в медиатеке. */
  duplicates: number
}

function BatchRow({ url, query, duplicates }: BatchRowProps) {
  const t = useT()
  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
      {query.isPending ? (
        <>
          <Skeleton className="size-11 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <p className="truncate text-caption text-muted-foreground">{displayUrl(url)}</p>
          </div>
        </>
      ) : query.isError ? (
        <>
          <CoverArt className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-small text-muted-foreground">{displayUrl(url)}</p>
            <p role="alert" className="truncate text-small text-destructive">
              {errorMessage(query.error, t("Не открылось"))}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            {t("Повторить")}
          </Button>
        </>
      ) : (
        <BatchReady probe={query.data} duplicates={duplicates} />
      )}
    </li>
  )
}

function BatchReady({ probe, duplicates }: { probe: ProbeResult; duplicates: number }) {
  const t = useT()
  const fresh = defaultSelection(probe.entries).size
  const tracks = countLabel(probe.entries.length, TRACKS)
  const info =
    probe.kind === "single"
      ? t("Трек, {duration}", { duration: formatDuration(probe.entries[0]?.duration) })
      : probe.is_album
        ? t("Альбом, {tracks}", { tracks })
        : t("Плейлист, {tracks}", { tracks })
  return (
    <>
      <CoverArt src={probe.cover_url ?? probe.thumbnail} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{probe.title}</p>
        <p className="truncate text-small text-muted-foreground">
          {info}
          {fresh === 0 ? t(", всё уже скачано") : ""}
          {duplicates > 0 ? t(", в медиатеке уже {tracks}", { tracks: countLabel(duplicates, TRACKS) }) : ""}
        </p>
      </div>
      <CircleCheck className="size-4 shrink-0 text-success" aria-label={t("Готово к загрузке")} />
    </>
  )
}
