import { ExternalLink, FolderOpen, History } from "lucide-react"
import { useState } from "react"
import { fileAudioUrl, fileCoverUrl } from "@/api/client"
import type { HistoryItem } from "@/api/downloads"
import { useHistory } from "@/api/jobs"
import { CoverArt } from "@/components/common/CoverArt"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { PlayButton } from "@/features/player/PlayButton"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { getLocale } from "@/i18n/locale"
import { useT } from "@/i18n/useT"
import { formatRelative } from "@/lib/format"
import { openUrl, revealPath } from "@/lib/platform"

const DATE_TIME = {
  ru: new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }),
  en: new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }),
}

/** Вкладка «История»: всё скачанное с источником и итоговым путём, поиск и подгрузка. */
export function HistoryList() {
  const t = useT()
  const [search, setSearch] = useState("")
  const query = useDebouncedValue(search.trim(), 300)
  const history = useHistory(query)
  const slow = useDelayedFlag(history.isPending, 300)
  const items = history.data?.pages.flat() ?? []

  return (
    <div className="grid grid-cols-1 gap-3">
      <Input
        type="search"
        aria-label={t("Поиск по истории")}
        placeholder={t("Название, исполнитель или альбом")}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="max-w-sm"
      />
      {history.isPending ? (
        slow ? (
          <HistorySkeleton />
        ) : null
      ) : history.isError ? (
        <ErrorNotice error={history.error} onRetry={() => void history.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title={query ? t("Ничего не нашлось") : t("Здесь появится всё скачанное")}
          description={query ? t("Попробуйте другой запрос") : t("С источником и итоговым путём каждого файла")}
        />
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border border-border bg-card">
            {items.map((item) => (
              <HistoryRow key={item.item_id} item={item} />
            ))}
          </ul>
          {history.hasNextPage && (
            <Button
              variant="outline"
              className="justify-self-center"
              disabled={history.isFetchingNextPage}
              onClick={() => void history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? t("Загружаю...") : t("Показать ещё")}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const t = useT()
  const dateTime = getLocale() === "en" ? DATE_TIME.en : DATE_TIME.ru
  const path = item.exists ? item.path : null
  const title = item.title ?? t("Без названия")
  const meta = [item.artist, item.album].filter(Boolean).join(" · ")
  const location = item.path
    ? item.exists
      ? item.path
      : t("Файла больше нет: {path}", { path: item.path })
    : t("Путь неизвестен")
  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
      <CoverArt src={path ? fileCoverUrl(path) : null} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        {meta && <p className="truncate text-small text-muted-foreground">{meta}</p>}
        <p className="truncate font-mono text-caption text-muted-foreground" title={item.path ?? undefined}>
          {location}
        </p>
      </div>
      <span className="shrink-0 text-caption text-muted-foreground" title={dateTime.format(new Date(item.downloaded_at))}>
        {formatRelative(item.downloaded_at)}
      </span>
      {path && (
        <PlayButton
          size="sm"
          track={{ id: `file:${path}`, src: fileAudioUrl(path) ?? "", title, subtitle: item.artist, cover: fileCoverUrl(path) }}
        />
      )}
      {path && <IconAction label={t("Показать в проводнике")} icon={FolderOpen} onClick={() => void revealPath(path)} />}
      <IconAction label={t("Открыть источник")} icon={ExternalLink} onClick={() => void openUrl(item.source_url)} />
    </li>
  )
}

function HistorySkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Загружаю историю")} className="overflow-hidden rounded-xl border border-border">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
          <Skeleton className="size-10 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  )
}
