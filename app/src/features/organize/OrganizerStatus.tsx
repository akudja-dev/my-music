import { LoaderCircle } from "lucide-react"
import { useT } from "@/i18n/useT"
import { useOrganizer } from "@/stores/organizer"

/** Чем занят организатор: задача, текущая группа, ход и очередь. Пока он свободен, ничего. */
export function OrganizerStatus() {
  const t = useT()
  const busy = useOrganizer((state) => state.busy)
  const task = useOrganizer((state) => state.task)
  const queued = useOrganizer((state) => state.queued)
  const progress = useOrganizer((state) => state.progress)
  if (!busy) return null
  const step = progress?.total ? t("{current} из {total}", { current: progress.current, total: progress.total }) : null
  return (
    <div
      role="status"
      className="flex max-w-md items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-caption text-muted-foreground"
    >
      <LoaderCircle
        className="size-3.5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span className="truncate font-medium text-foreground">{task ?? t("Организатор работает")}</span>
      {progress?.message && <span className="min-w-0 truncate">{progress.message}</span>}
      {step && <span className="shrink-0 tabular-nums">{step}</span>}
      {queued > 0 && <span className="shrink-0">{t("ещё {count} в очереди", { count: queued })}</span>}
    </div>
  )
}
