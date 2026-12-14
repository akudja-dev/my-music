import { useVirtualizer } from "@tanstack/react-virtual"
import { FolderOpen } from "lucide-react"
import { type CSSProperties, memo, useCallback, useRef } from "react"
import { type JobCommand, useJobCommand } from "@/api/jobs"
import type { Job, JobItem } from "@/api/types"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { formatSpeed } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { ItemError } from "./ItemError"
import { itemStatus } from "./status"

/** Обычное задание рисуется целиком; виртуализация нужна длинным плейлистам. */
const VIRTUAL_FROM = 60
const ROW_HEIGHT = 44

/** Треки плейлиста внутри карточки: состояние каждого, прогресс, ошибки. */
export function JobItems({ job }: { job: Job }) {
  const t = useT()
  const command = useJobCommand()
  const mutate = command.mutate
  const jobId = job.id
  // Стабильная ссылка: иначе memo(ItemRow) бесполезен, а тик прогресса
  // перерисовывает все строки плейлиста, а не только изменившуюся.
  const onRetry = useCallback(() => mutate({ id: jobId, command: "retry" as JobCommand }), [mutate, jobId])
  const numbers = job.items.map((item, index) => item.tags.tracknumber ?? index + 1)
  return job.items.length > VIRTUAL_FROM ? (
    <VirtualItems job={job} numbers={numbers} onRetry={onRetry} />
  ) : (
    <ol aria-label={t("Треки: {title}", { title: job.title })} className="mt-1 grid grid-cols-1 gap-0.5">
      {job.items.map((item, index) => (
        <ItemRow key={item.id} item={item} number={numbers[index]} onRetry={onRetry} />
      ))}
    </ol>
  )
}

function VirtualItems({ job, numbers, onRetry }: { job: Job; numbers: number[]; onRetry: () => void }) {
  const t = useT()
  const parent = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: job.items.length,
    getScrollElement: () => parent.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  })
  return (
    <div
      ref={parent}
      role="list"
      aria-label={t("Треки: {title}", { title: job.title })}
      className="mt-1 max-h-[420px] overflow-y-auto"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => (
          <ItemRow
            key={job.items[row.index].id}
            item={job.items[row.index]}
            number={numbers[row.index]}
            onRetry={onRetry}
            virtual
            measure={virtualizer.measureElement}
            style={{ position: "absolute", top: 0, left: 0, width: "100%", transform: `translateY(${row.start}px)` }}
          />
        ))}
      </div>
    </div>
  )
}

interface ItemRowProps {
  item: JobItem
  number: number
  onRetry: () => void
  style?: CSSProperties
  measure?: (element: HTMLElement | null) => void
  /** В виртуальном списке строка это div с ролью, а не li внутри ol. */
  virtual?: boolean
}

/** Номер: трек альбома, иначе место в задании (idx бэкенда с единицы и у глав бывает 1001). */
const ItemRow = memo(function ItemRow({ item, number, onRetry, style, measure, virtual }: ItemRowProps) {
  const t = useT()
  const status = itemStatus(item)
  const title = item.tags.title ?? item.title ?? item.url
  const path = item.final_path ?? (item.state === "done" ? item.file_path : null)
  const Tag = virtual ? "div" : "li"
  return (
    <Tag
      ref={measure}
      role={virtual ? "listitem" : undefined}
      style={style}
      className="rounded-lg px-2 py-1.5 transition-colors duration-120 hover:bg-accent/60"
    >
      <div className="flex items-center gap-3">
        <span className="w-6 shrink-0 text-right text-caption text-muted-foreground tabular-nums">{number}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-small">{title}</p>
          {item.state === "downloading" && (
            <ProgressBar value={item.progress} label={t("Прогресс: {title}", { title })} className="mt-1" />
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
            aria-label={t("Показать в проводнике: {title}", { title })}
            title={t("Показать в проводнике")}
            onClick={() => void revealPath(path)}
          >
            <FolderOpen />
          </Button>
        )}
      </div>
      {item.state === "failed" && item.error && <ItemError error={item.error} onRetry={onRetry} compact />}
    </Tag>
  )
})
