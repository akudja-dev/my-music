import { useVirtualizer } from "@tanstack/react-virtual"
import { type CSSProperties, useId, useRef } from "react"
import { previewAudioUrl } from "@/api/client"
import type { Duplicate } from "@/api/collection"
import type { Entry } from "@/api/downloads"
import { CoverArt } from "@/components/common/CoverArt"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { PlayButton } from "@/features/player/PlayButton"
import { useT } from "@/i18n/useT"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"
import { duplicateHint, duplicateLabel } from "./duplicates"

const ROW_HEIGHT = 56
/** Обычный альбом рисуется целиком; виртуализация нужна длинным плейлистам. */
const VIRTUAL_FROM = 60
const LIST = "mt-3 max-h-[520px] overflow-y-auto rounded-xl border border-border bg-card"

interface EntryListProps {
  entries: readonly Entry[]
  selection: ReadonlySet<string>
  onToggle: (id: string) => void
  probeId: string
  /** Треки, которые уже лежат в медиатеке. */
  duplicates?: ReadonlyMap<string, Duplicate>
}

/** Список треков плейлиста: короткий целиком, длинный виртуализирован, сотни строк без тормозов. */
export function EntryList(props: EntryListProps) {
  return props.entries.length > VIRTUAL_FROM ? <VirtualEntries {...props} /> : <PlainEntries {...props} />
}

function PlainEntries({ entries, selection, onToggle, probeId, duplicates }: EntryListProps) {
  const t = useT()
  return (
    <div role="list" aria-label={t("Треки")} className={LIST}>
      {entries.map((entry, index) => (
        <EntryRow
          key={entry.id}
          entry={entry}
          position={index + 1}
          checked={selection.has(entry.id)}
          onToggle={onToggle}
          probeId={probeId}
          duplicate={duplicates?.get(entry.id)}
        />
      ))}
    </div>
  )
}

function VirtualEntries({ entries, selection, onToggle, probeId, duplicates }: EntryListProps) {
  const t = useT()
  const parent = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parent.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  })

  return (
    <div ref={parent} role="list" aria-label={t("Треки")} className={LIST}>
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => {
          const entry = entries[row.index]
          return (
            <EntryRow
              key={entry.id}
              entry={entry}
              position={row.index + 1}
              checked={selection.has(entry.id)}
              onToggle={onToggle}
              probeId={probeId}
              duplicate={duplicates?.get(entry.id)}
              style={{ position: "absolute", top: 0, left: 0, transform: `translateY(${row.start}px)` }}
            />
          )
        })}
      </div>
    </div>
  )
}

interface EntryRowProps {
  entry: Entry
  position: number
  checked: boolean
  onToggle: (id: string) => void
  probeId: string
  duplicate?: Duplicate
  style?: CSSProperties
}

function EntryRow({ entry, position, checked, onToggle, probeId, duplicate, style }: EntryRowProps) {
  const t = useT()
  const id = useId()
  const title = entry.tags.title ?? entry.title
  const artist = entry.tags.artist ?? entry.uploader
  return (
    <div
      role="listitem"
      style={{ height: ROW_HEIGHT, ...style }}
      className={cn(
        "flex w-full items-center gap-3 border-b border-border px-3 last:border-b-0",
        !entry.available && "opacity-60",
      )}
    >
      <Checkbox
        id={id}
        aria-label={title}
        checked={checked}
        disabled={!entry.available}
        onCheckedChange={() => onToggle(entry.id)}
      />
      <span className="w-6 shrink-0 text-right text-caption text-muted-foreground tabular-nums">
        {entry.index ?? position}
      </span>
      <CoverArt src={entry.thumbnail} className="size-9" />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block truncate font-medium">{title}</span>
        {artist && <span className="block truncate text-small text-muted-foreground">{artist}</span>}
      </label>
      {entry.already_downloaded && <Badge variant="secondary">{t("Уже скачано")}</Badge>}
      {duplicate && (
        <Badge variant="secondary" title={duplicateHint(duplicate)}>
          {duplicateLabel(duplicate)}
        </Badge>
      )}
      {!entry.available && (
        <Badge variant="outline" className="text-destructive">
          {t("Недоступно")}
        </Badge>
      )}
      <span className="w-12 shrink-0 text-right text-small text-muted-foreground tabular-nums">
        {formatDuration(entry.duration)}
      </span>
      {entry.available && (
        <PlayButton
          size="sm"
          track={{
            id: `preview:${probeId}:${entry.id}`,
            src: previewAudioUrl(probeId, entry.id) ?? "",
            title,
            subtitle: artist,
            cover: entry.thumbnail,
          }}
        />
      )}
    </div>
  )
}
