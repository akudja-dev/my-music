import type { DecisionSummary } from "@/api/types"
import { CoverArt } from "@/components/common/CoverArt"
import { useT } from "@/i18n/useT"
import { FILES, countLabel, formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"

interface DecisionListProps {
  items: DecisionSummary[]
  selectedId: string | null
  onSelect: (groupId: string) => void
}

/** Спорные группы слева: обложка загрузки, название, сколько файлов и когда появилась. */
export function DecisionList({ items, selectedId, onSelect }: DecisionListProps) {
  const t = useT()
  return (
    <nav aria-label={t("Спорные группы")} className="sticky top-0 grid grid-cols-1 gap-1">
      {items.map((item) => {
        const selected = item.group_id === selectedId
        return (
          <button
            key={item.group_id}
            type="button"
            aria-current={selected ? "true" : undefined}
            onClick={() => onSelect(item.group_id)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              selected ? "bg-primary/10" : "hover:bg-accent",
            )}
          >
            <CoverArt src={item.thumbnail} className="size-10" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-small font-medium">{item.title}</span>
              <span className="block truncate text-caption text-muted-foreground">
                {countLabel(item.files.length, FILES)} · {formatRelative(item.created_at)}
              </span>
            </span>
          </button>
        )
      })}
    </nav>
  )
}
