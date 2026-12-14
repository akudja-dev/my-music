import { useState } from "react"
import { useActiveJobSummary, useActiveJobs } from "@/api/queries"
import type { Job } from "@/api/types"
import { ProgressBar } from "@/components/common/ProgressBar"
import { ProgressRing } from "@/components/common/ProgressRing"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/useT"
import { JOBS, countLabel, formatPercent } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"

export function activitySummary(jobs: readonly Job[]): { count: number; progress: number } {
  if (!jobs.length) return { count: 0, progress: 0 }
  return { count: jobs.length, progress: jobs.reduce((sum, job) => sum + job.progress, 0) / jobs.length }
}

/** Кольцо активных загрузок в строке заголовка; по клику список с прогрессом. */
export function ActivityIndicator() {
  // Кольцо смотрит только на число и средний прогресс: тик прогресса отдельного
  // трека не должен перерисовывать шапку. Список живёт в раскрытом поповере.
  const t = useT()
  const summary = useActiveJobSummary().data ?? { count: 0, progress: 0 }
  const navigate = useNavigation((state) => state.navigate)
  const [open, setOpen] = useState(false)
  const { count, progress } = summary
  if (count === 0) return null
  const percent = formatPercent(progress)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={t("Загрузки: {count}, {percent}", { count: countLabel(count, JOBS), percent })}
              className="relative flex size-8 items-center justify-center rounded-md text-foreground/85 transition-colors duration-120 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ProgressRing value={progress} size={22} />
              <span className="absolute text-[10px] font-semibold tabular-nums">{count}</span>
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{t("Загрузки: {percent}", { percent })}</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" sideOffset={6} className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <span className="text-body font-medium">{t("Загрузки")}</span>
          <span className="text-caption text-muted-foreground">{countLabel(count, JOBS)}</span>
        </div>
        <ActivityJobs />
        <div className="border-t p-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => {
              setOpen(false)
              navigate("queue")
            }}
          >
            {t("Открыть очередь")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** Список активных заданий: подписка на весь кэш только пока поповер открыт. */
function ActivityJobs() {
  const jobs = useActiveJobs().data ?? []
  return (
    <ul className="max-h-72 overflow-y-auto py-1">
      {jobs.slice(0, 8).map((job) => (
        <li key={job.id} className="px-3.5 py-2">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-small font-medium">{job.title}</span>
            <span className="shrink-0 text-caption tabular-nums text-muted-foreground">{formatPercent(job.progress)}</span>
          </div>
          <ProgressBar
            value={job.progress}
            label={job.title}
            tone={job.state === "paused" ? "muted" : "primary"}
            className="mt-1.5"
          />
        </li>
      ))}
    </ul>
  )
}
