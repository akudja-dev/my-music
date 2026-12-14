import { ChevronRight, SearchX } from "lucide-react"
import { type SearchItem, type SearchSource, useSearch } from "@/api/downloads"
import { CoverArt } from "@/components/common/CoverArt"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"
import { formatDuration } from "@/lib/format"
import { useDownload } from "./store"

const SOURCES: readonly { value: SearchSource; label: string }[] = [
  { value: "ytmusic_songs", label: "Песни" },
  { value: "ytmusic_albums", label: "Альбомы" },
  { value: "youtube", label: "YouTube" },
  { value: "soundcloud", label: "SoundCloud" },
]

const KIND_LABELS: Partial<Record<SearchItem["kind"], string>> = { album: "Альбом", playlist: "Плейлист" }

const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

/** Результаты поиска с выбором источника; клик открывает превью поверх. */
export function SearchResults({ query }: { query: string }) {
  const t = useT()
  const source = useDownload((state) => state.source)
  const setSource = useDownload((state) => state.setSource)
  const openResult = useDownload((state) => state.openResult)
  const search = useSearch(query, source)
  const slow = useDelayedFlag(search.isPending, 300)

  return (
    <section aria-label={t("Результаты поиска: {query}", { query })}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label={t("Где искать")}
          value={source}
          onValueChange={(value) => value && setSource(value as SearchSource)}
        >
          {SOURCES.map(({ value, label }) => (
            <ToggleGroupItem key={value} value={value} className={SELECTED}>
              {t(label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {source.startsWith("ytmusic") && (
          <span className="text-small text-muted-foreground">{t("в YouTube Music")}</span>
        )}
      </div>
      {search.isPending ? (
        slow ? (
          <ResultsSkeleton />
        ) : null
      ) : search.isError ? (
        <ErrorNotice error={search.error} onRetry={() => void search.refetch()} />
      ) : search.data.items.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title={t("Ничего не нашлось")}
          description={t("Попробуйте другой источник или уточните запрос")}
        />
      ) : (
        <ul className="overflow-hidden rounded-xl border border-border bg-card">
          {search.data.items.map((item, index) => (
            <SearchRow key={item.url} item={item} index={index} onOpen={() => openResult(item.url)} />
          ))}
        </ul>
      )}
    </section>
  )
}

function SearchRow({ item, index, onOpen }: { item: SearchItem; index: number; onOpen: () => void }) {
  const t = useT()
  const meta = [item.artist, item.album, item.year].filter(Boolean).join(" · ")
  const kind = KIND_LABELS[item.kind]
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 9) * 25}ms` }}
      className="border-b border-border last:border-b-0 animate-rise-in"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors duration-120 hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <CoverArt src={item.thumbnail} className="size-11" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.title}</span>
          {meta && <span className="block truncate text-small text-muted-foreground">{meta}</span>}
        </span>
        {kind && <Badge variant="secondary">{t(kind)}</Badge>}
        {item.duration ? (
          <span className="shrink-0 text-small tabular-nums text-muted-foreground">{formatDuration(item.duration)}</span>
        ) : null}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  )
}

function ResultsSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Ищу")} className="overflow-hidden rounded-xl border border-border bg-card">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
          <Skeleton className="size-11 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}
