import { FolderOpen } from "lucide-react"
import { type HistoryItem, useRecentHistory } from "@/api/downloads"
import { fileAudioUrl, fileCoverUrl } from "@/api/client"
import { CoverArt } from "@/components/common/CoverArt"
import { Button } from "@/components/ui/button"
import { PlayButton } from "@/features/player/PlayButton"
import { useT } from "@/i18n/useT"
import { formatRelative } from "@/lib/format"
import { revealPath } from "@/lib/platform"

/** Лента последних загрузок на главном экране: послушать, показать в проводнике. */
export function RecentDownloads() {
  const t = useT()
  const history = useRecentHistory(6)
  const items = history.data ?? []
  if (!items.length) return null
  return (
    <section aria-labelledby="recent-downloads" className="mt-10">
      <h2 id="recent-downloads" className="mb-3 text-subtitle font-semibold">
        {t("Недавние загрузки")}
      </h2>
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {items.map((item, index) => (
          <RecentRow key={item.item_id} item={item} index={index} />
        ))}
      </ul>
    </section>
  )
}

function RecentRow({ item, index }: { item: HistoryItem; index: number }) {
  const t = useT()
  const path = item.exists ? item.path : null
  const title = item.title ?? t("Без названия")
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 9) * 25}ms` }}
      className="flex items-center gap-3 px-3 py-2 transition-colors duration-120 hover:bg-accent animate-rise-in"
    >
      <CoverArt src={path ? fileCoverUrl(path) : null} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-small text-muted-foreground">
          {[item.artist, item.album].filter(Boolean).join(" · ")}
        </p>
      </div>
      <span className="shrink-0 text-caption text-muted-foreground">{formatRelative(item.downloaded_at)}</span>
      {path && (
        <>
          <PlayButton
            size="sm"
            track={{
              id: `file:${path}`,
              src: fileAudioUrl(path) ?? "",
              title,
              subtitle: item.artist,
              cover: fileCoverUrl(path),
            }}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("Показать в проводнике")}
            title={t("Показать в проводнике")}
            onClick={() => void revealPath(path)}
          >
            <FolderOpen />
          </Button>
        </>
      )}
    </li>
  )
}
