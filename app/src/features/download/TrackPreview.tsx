import { Library } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { previewAudioUrl } from "@/api/client"
import {
  type PredictBody,
  type ProbeResult,
  type TagPatch,
  useCreateJob,
  usePrediction,
} from "@/api/downloads"
import { useSettings } from "@/api/queries"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useT } from "@/i18n/useT"
import { errorMessage } from "@/lib/errors"
import { TRACKS, countLabel, formatDuration } from "@/lib/format"
import { SOURCE_LABELS, sourceOf } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { ChaptersCard } from "./ChaptersCard"
import { DownloadBar } from "./DownloadBar"
import { useDuplicates } from "./duplicates"
import { MetadataCard } from "./MetadataCard"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { bestFormat, describeOutcome, downloadSteps, streamLabel } from "./outcome"
import { PredictionCard } from "./PredictionCard"
import { PreviewHeader } from "./PreviewHeader"
import { useDownload } from "./store"
import { type EditableTags, tagPatch, toEditable } from "./tags"

/** Превью одиночного трека: шапка, метаданные, прогноз, главы, опции и «Скачать». */
export function TrackPreview({ probe }: { probe: ProbeResult }) {
  const t = useT()
  const entry = probe.entries[0]
  const [tags, setTags] = useState<EditableTags>(() => toEditable(entry.tags))
  const [splitChapters, setSplitChapters] = useState(false)
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)

  const patch = tagPatch(entry.tags, tags)
  const patchKey = useDebouncedValue(JSON.stringify(patch ?? {}), 700)
  const predictBody = useMemo<PredictBody>(() => {
    const overrides = JSON.parse(patchKey) as TagPatch
    return {
      probe_id: probe.probe_id,
      entry_ids: [entry.id],
      mode: "tracks",
      format: download.options.format,
      overrides: Object.keys(overrides).length ? { [entry.id]: overrides } : {},
    }
  }, [patchKey, probe.probe_id, entry.id, download.options.format])
  const prediction = usePrediction(predictBody)
  const duplicate = useDuplicates({
    probe_id: probe.probe_id,
    entry_ids: [entry.id],
    mode: "tracks",
    overrides: predictBody.overrides,
  }).get(entry.id)

  const source = bestFormat(probe.formats)
  const outcome = describeOutcome(download.options, source)
  const extra = splitChapters
    ? [t("разбивка на {tracks} по главам", { tracks: countLabel(probe.chapters.length, TRACKS) })]
    : []
  const cover = entry.cover_url ?? probe.cover_url ?? entry.thumbnail ?? probe.thumbnail
  const title = tags.title.trim() || entry.title
  const subtitle = tags.artist.trim() || entry.uploader

  const start = () =>
    createJob.mutate(
      {
        probe_id: probe.probe_id,
        entry_ids: [entry.id],
        mode: "tracks",
        options: { ...download.options, split_chapters: splitChapters },
        overrides: patch ? { [entry.id]: patch } : {},
        ...(duplicate ? { keep_duplicates: [entry.id] } : {}),
      },
      {
        onSuccess: (job) => {
          toast.success(t("«{title}» в очереди", { title: job.title }), {
            action: { label: t("Открыть очередь"), onClick: () => navigate("queue") },
          })
          reset()
        },
        onError: (error) => toast.error(errorMessage(error, t("Не удалось поставить в очередь"))),
      },
    )

  return (
    <div className="animate-rise-in">
      <PreviewHeader
        cover={cover}
        title={title}
        subtitle={subtitle}
        play={{
          id: `preview:${probe.probe_id}:${entry.id}`,
          src: previewAudioUrl(probe.probe_id, entry.id) ?? "",
          title,
          subtitle,
          cover,
        }}
        badges={
          <>
            <Badge variant="secondary">{SOURCE_LABELS[sourceOf(probe.source_url)]}</Badge>
            {entry.duration ? (
              <Badge variant="outline" className="tabular-nums">
                {formatDuration(entry.duration)}
              </Badge>
            ) : null}
            {source && <Badge variant="outline">{streamLabel(source)}</Badge>}
          </>
        }
      />
      {duplicate && (
        <Alert className="mt-6">
          <Library />
          <AlertTitle>
            {duplicate.same_album
              ? t("Этот трек уже есть в медиатеке")
              : t("Похоже, этот трек уже есть в медиатеке")}
          </AlertTitle>
          <AlertDescription>
            <span className="break-all font-mono text-caption">{duplicate.path}</span>
          </AlertDescription>
        </Alert>
      )}
      <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <MetadataCard tags={tags} onChange={setTags} />
        <PredictionCard query={prediction} />
        {probe.chapters.length > 0 && (
          <ChaptersCard chapters={probe.chapters} split={splitChapters} onSplitChange={setSplitChapters} />
        )}
        <OptionsCard state={download} formats={probe.formats} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize, extra)}
        label={duplicate ? t("Скачать повторно") : t("Скачать")}
        busy={createJob.isPending}
        onDownload={start}
      />
    </div>
  )
}
