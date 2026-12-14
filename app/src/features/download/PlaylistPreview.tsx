import { useMemo, useState } from "react"
import { toast } from "sonner"
import { type JobMode, type PredictBody, type ProbeResult, useCreateJob, usePrediction } from "@/api/downloads"
import { useSettings } from "@/api/queries"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useT } from "@/i18n/useT"
import { TRACKS, countLabel, formatDuration } from "@/lib/format"
import { SOURCE_LABELS, sourceOf } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { AlbumCard } from "./AlbumCard"
import { DownloadBar } from "./DownloadBar"
import { useDuplicates, withoutIds } from "./duplicates"
import { EntryList } from "./EntryList"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { bestFormat, describeOutcome, downloadSteps } from "./outcome"
import { PredictionCard } from "./PredictionCard"
import { PreviewHeader } from "./PreviewHeader"
import { defaultSelection, filterEntries, selectable, setVisible, toggleEntry, totalDuration } from "./selection"
import { useDownload } from "./store"
import { type AlbumFields, albumFields, albumPatch } from "./tags"
import { errorMessage } from "@/lib/errors"

const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

/** Превью плейлиста или альбома: выбор треков, режим, метаданные альбома, прогноз по кнопке. */
export function PlaylistPreview({ probe }: { probe: ProbeResult }) {
  const t = useT()
  const [selection, setSelection] = useState(() => defaultSelection(probe.entries))
  const [filter, setFilter] = useState("")
  const [mode, setMode] = useState<JobMode>(probe.is_album ? "album" : "tracks")
  const [album, setAlbum] = useState<AlbumFields>(() => albumFields(probe))
  const [checkRequested, setCheckRequested] = useState(false)
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)

  const visible = useMemo(() => filterEntries(probe.entries, filter), [probe.entries, filter])
  const chosen = probe.entries.filter((entry) => selection.has(entry.id)).map((entry) => entry.id)
  const available = selectable(probe.entries).length
  const override = mode === "album" ? albumPatch(probe.album, album) : null
  const duplicates = useDuplicates({ probe_id: probe.probe_id, mode, album_override: override }, (ids) =>
    setSelection((current) => withoutIds(current, ids)),
  )
  const keepDuplicates = chosen.filter((id) => duplicates.has(id))

  const bodyKey = useDebouncedValue(
    checkRequested && chosen.length
      ? JSON.stringify({
          probe_id: probe.probe_id,
          entry_ids: chosen,
          mode,
          format: download.options.format,
          album_override: override,
        })
      : "",
    700,
  )
  const predictBody = useMemo(() => (bodyKey ? (JSON.parse(bodyKey) as PredictBody) : null), [bodyKey])
  const prediction = usePrediction(predictBody)
  const outcome = describeOutcome(download.options, bestFormat(probe.formats))

  const start = () =>
    createJob.mutate(
      {
        probe_id: probe.probe_id,
        entry_ids: chosen,
        mode,
        options: download.options,
        album_override: override,
        ...(keepDuplicates.length ? { keep_duplicates: keepDuplicates } : {}),
      },
      {
        onSuccess: (job) => {
          toast.success(t("«{title}» в очереди: {tracks}", { title: job.title, tracks: countLabel(chosen.length, TRACKS) }), {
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
        size="md"
        cover={probe.cover_url ?? probe.thumbnail}
        title={probe.title}
        subtitle={probe.album?.albumartist ?? probe.uploader}
        badges={
          <>
            <Badge variant="secondary">{probe.is_album ? t("Альбом") : t("Плейлист")}</Badge>
            <Badge variant="outline">{countLabel(probe.entries.length, TRACKS)}</Badge>
            <Badge variant="outline" className="tabular-nums">
              {formatDuration(probe.duration_total ?? totalDuration(probe.entries))}
            </Badge>
            <Badge variant="outline">{SOURCE_LABELS[sourceOf(probe.source_url)]}</Badge>
            {duplicates.size > 0 && (
              <Badge variant="outline">{t("В медиатеке: {count}", { count: duplicates.size })}</Badge>
            )}
          </>
        }
      />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Input
          aria-label={t("Фильтр треков")}
          placeholder={t("Фильтр по названию или исполнителю")}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="w-72"
        />
        <Button variant="ghost" size="sm" onClick={() => setSelection(setVisible(selection, visible, true))}>
          {t("Выбрать всё")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setSelection(setVisible(selection, visible, false))}>
          {t("Снять всё")}
        </Button>
        <div className="flex-1" />
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label={t("Режим загрузки")}
          value={mode}
          onValueChange={(value) => value && setMode(value as JobMode)}
        >
          <ToggleGroupItem value="album" className={SELECTED}>
            {t("Как альбом")}
          </ToggleGroupItem>
          <ToggleGroupItem value="tracks" className={SELECTED}>
            {t("Отдельные треки")}
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <EntryList
        entries={visible}
        selection={selection}
        onToggle={(id) => setSelection(toggleEntry(selection, id))}
        probeId={probe.probe_id}
        duplicates={duplicates}
      />
      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {mode === "album" && <AlbumCard value={album} onChange={setAlbum} />}
        <PredictionCard
          query={prediction}
          idle={!checkRequested}
          action={
            <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => setCheckRequested(true)}>
              {t("Проверить в MusicBrainz")}
            </Button>
          }
        />
        <OptionsCard state={download} formats={probe.formats} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize, mode === "album" ? [t("одним альбомом")] : [])}
        label={t("Скачать {chosen} из {available}", { chosen: chosen.length, available })}
        disabled={!chosen.length}
        busy={createJob.isPending}
        onDownload={start}
      />
    </div>
  )
}
