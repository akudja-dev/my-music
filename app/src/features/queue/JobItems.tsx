import { FolderOpen } from "lucide-react"
import { type JobCommand, useJobCommand } from "@/api/jobs"
import type { Job, JobItem } from "@/api/types"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { formatSpeed } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { ItemError } from "./ItemError"
import { itemStatus } from "./status"

/** Треки плейлиста внутри карточки: состояние каждого, прогресс, ошибки. */
export function JobItems({ job }: { job: Job }) {
  const command = useJobCommand()
  const retry = (name: JobCommand) => command.mutate({ id: job.id, command: name })
  return (
    <ol aria-label={`Треки: ${job.title}`} className="mt-1 grid grid-cols-1 gap-0.5">
      {job.items.map((item, index) => (
        <ItemRow
          key={item.id}
          item={item}
          number={item.tags.tracknumber ?? index + 1}
          onRetry={() => retry("retry")}
        />
      ))}
    </ol>
  )
}

/** Номер: трек альбома, иначе место в задании (idx бэкенда с единицы и у глав бывает 1001). */
function ItemRow({ item, number, onRetry }: { item: JobItem; number: number; onRetry: () => void }) {
  const status = itemStatus(item)
  const title = item.tags.title ?? item.title ?? item.url
  const path = item.final_path ?? (item.state === "done" ? item.file_path : null)
  return (
    <li className="rounded-lg px-2 py-1.5 transition-colors duration-120 hover:bg-accent/60">
      <div className="flex items-center gap-3">
        <span className="w-6 shrink-0 text-right text-caption text-muted-foreground tabular-nums">{number}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-small">{title}</p>
          {item.state === "downloading" && (
            <ProgressBar value={item.progress} label={`Прогресс: ${title}`} className="mt-1" />
          )}
        </div>
        {item.state === "downloading" && item.speed ? (
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">{formatSpeed(item.speed)}</span>
        ) : null}
        <StatusBadge tone={status.tone} icon={status.icon} spin={status.spin}>
          {status.label}
        </StatusBadge>
        {path && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Показать в проводнике: ${title}`}
            title="Показать в проводнике"
            onClick={() => void revealPath(path)}
          >
            <FolderOpen />
          </Button>
        )}
      </div>
      {item.state === "failed" && item.error && <ItemError error={item.error} onRetry={onRetry} compact />}
    </li>
  )
}
