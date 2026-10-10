import { type UseQueryResult, useQueries } from "@tanstack/react-query"
import { CircleCheck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type ProbeResult, probeQuery, useCreateJob } from "@/api/downloads"
import { useBackendReady, useSettings } from "@/api/queries"
import { CoverArt } from "@/components/common/CoverArt"
import { PageHeader } from "@/components/common/PageHeader"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { JOBS, TRACKS, countLabel, formatDuration } from "@/lib/format"
import { displayUrl } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { DownloadBar } from "./DownloadBar"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { describeOutcome, downloadSteps } from "./outcome"
import { defaultSelection } from "./selection"
import { MAX_BATCH, useDownload } from "./store"

interface BatchPreviewProps {
  urls: string[]
  dropped: number
}

/** Несколько ссылок сразу: каждая пробуется отдельно, битые не мешают остальным. */
export function BatchPreview({ urls, dropped }: BatchPreviewProps) {
  const ready = useBackendReady()
  const probes = useQueries({ queries: urls.map((url) => probeQuery(url, ready)) })
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)
  const [busy, setBusy] = useState(false)

  const plans = probes
    .flatMap((query) => (query.data ? [query.data] : []))
    .map((probe) => ({ probe, entryIds: [...defaultSelection(probe.entries)] }))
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
          mode: probe.is_album ? "album" : "tracks",
          options: download.options,
        })
        created += 1
      } catch (error) {
        toast.error(`«${probe.title}»: ${error instanceof Error ? error.message : "не поставлено в очередь"}`)
      }
    }
    setBusy(false)
    if (created) {
      toast.success(`В очереди ${countLabel(created, JOBS)}`, {
        action: { label: "Открыть очередь", onClick: () => navigate("queue") },
      })
      reset()
    }
  }

  return (
    <div className="animate-rise-in">
      <PageHeader title="Несколько ссылок" description="Каждая ссылка станет отдельным заданием с общими опциями." />
      {dropped > 0 && (
        <p className="mb-3 text-small text-warning">
          Открыты первые {MAX_BATCH} ссылок, ещё {dropped} пропущено: добавьте их следующим заходом.
        </p>
      )}
      <ul className="overflow-hidden rounded-xl border border-border bg-card">
        {urls.map((url, index) => (
          <BatchRow key={url} url={url} query={probes[index]} />
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <OptionsCard state={download} formats={[]} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize)}
        label={`Скачать всё (${plans.length})`}
        disabled={!plans.length}
        busy={busy}
        onDownload={() => void start()}
      />
    </div>
  )
}

function BatchRow({ url, query }: { url: string; query: UseQueryResult<ProbeResult> }) {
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
              {query.error instanceof Error ? query.error.message : "Не открылось"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </>
      ) : (
        <BatchReady probe={query.data} />
      )}
    </li>
  )
}

function BatchReady({ probe }: { probe: ProbeResult }) {
  const fresh = defaultSelection(probe.entries).size
  const info =
    probe.kind === "single"
      ? `Трек, ${formatDuration(probe.entries[0]?.duration)}`
      : `${probe.is_album ? "Альбом" : "Плейлист"}, ${countLabel(probe.entries.length, TRACKS)}`
  return (
    <>
      <CoverArt src={probe.cover_url ?? probe.thumbnail} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{probe.title}</p>
        <p className="truncate text-small text-muted-foreground">
          {info}
          {fresh === 0 ? ", всё уже скачано" : ""}
        </p>
      </div>
      <CircleCheck className="size-4 shrink-0 text-success" aria-label="Готово к загрузке" />
    </>
  )
}
