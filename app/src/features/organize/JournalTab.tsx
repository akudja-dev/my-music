import { CircleCheck, History, Undo2 } from "lucide-react"
import { useState } from "react"
import { type Journal, useJournals } from "@/api/runs"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"
import { formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { JournalDetail } from "./JournalDetail"
import { journalCounts, journalSource } from "./journalLabels"

/** Вкладка «Журнал»: прогоны организации слева, операции выбранного и откат справа. */
export function JournalTab() {
  const t = useT()
  const journals = useJournals()
  const setTab = useNavigation((state) => state.setTab)
  const [selected, setSelected] = useState<string | null>(null)
  const slow = useDelayedFlag(journals.isPending, 300)

  if (journals.isPending) return slow ? <JournalSkeleton /> : null
  if (journals.isError) return <ErrorNotice error={journals.error} onRetry={() => void journals.refetch()} />
  const list = journals.data
  if (!list.length) {
    return (
      <EmptyState
        icon={History}
        title={t("Журнал пуст")}
        description={t("Здесь появятся прогоны организации: после загрузок, решений, входящих и разбора папок")}
        action={
          <Button variant="outline" onClick={() => setTab("organize", "runs")}>
            {t("Разобрать папку")}
          </Button>
        }
      />
    )
  }
  const current = list.find((journal) => journal.name === selected) ?? list[0]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
      <ul aria-label={t("Прогоны")} className="grid grid-cols-1 gap-1">
        {list.map((journal) => (
          <li key={journal.name}>
            <JournalRow
              journal={journal}
              selected={journal.name === current.name}
              onSelect={() => setSelected(journal.name)}
            />
          </li>
        ))}
      </ul>
      <JournalDetail key={current.name} journal={current} />
    </div>
  )
}

function JournalRow({ journal, selected, onSelect }: { journal: Journal; selected: boolean; onSelect: () => void }) {
  const t = useT()
  const counts = journalCounts(journal)
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        selected ? "bg-primary/10" : "hover:bg-accent",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-caption font-medium text-muted-foreground">{journalSource(journal.source)}</span>
          <span className="truncate font-medium">{journal.title ?? journal.name}</span>
        </p>
        <p className="truncate text-caption text-muted-foreground tabular-nums">
          {t("{when}, перемещено {moved}, теги {tagged}, обложки {covers}", {
            when: formatRelative(journal.created_at),
            moved: counts.moved,
            tagged: counts.tagged,
            covers: counts.covers,
          })}
        </p>
      </div>
      {journal.undone_at ? (
        <StatusBadge tone="muted" icon={Undo2}>
          {t("Отменён")}
        </StatusBadge>
      ) : (
        <StatusBadge tone="success" icon={CircleCheck}>
          {t("Применён")}
        </StatusBadge>
      )}
    </button>
  )
}

function JournalSkeleton() {
  const t = useT()
  return (
    <div
      aria-busy="true"
      aria-label={t("Загружаю журнал")}
      className="grid grid-cols-[minmax(0,1fr)_320px] gap-6 xl:grid-cols-[minmax(0,1fr)_400px]"
    >
      <div className="grid grid-cols-1 gap-1">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-14 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
