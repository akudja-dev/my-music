import { ChevronRight, Circle, CircleCheck, LoaderCircle } from "lucide-react"
import type { Run } from "@/api/runs"
import { ProgressBar } from "@/components/common/ProgressBar"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useRunClock } from "@/stores/runClock"
import { runStages, stageLabel } from "./runLabels"

interface RunProgressProps {
  run: Run
  canceling: boolean
  onCancel: () => void
}

/** Ход разбора: стадии, «N из M», оставшееся время, сколько групп готово, «Прервать». */
export function RunProgress({ run, canceling, onCancel }: RunProgressProps) {
  const t = useT()
  const eta = useRunClock((state) => state.clocks[run.id]?.eta ?? null)
  const stages = runStages(run.mode)
  const current = run.stage ? stages.indexOf(run.stage) : -1
  return (
    <section aria-label={t("Ход разбора")} className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4">
      <ol className="flex flex-wrap items-center gap-2 text-small">
        {stages.map((stage, index) => {
          const state = index < current ? "done" : index === current ? "current" : "pending"
          return (
            <li
              key={stage}
              aria-current={state === "current" ? "step" : undefined}
              className={cn(
                "flex items-center gap-1.5",
                state === "pending" ? "text-muted-foreground" : "text-foreground",
                state === "current" && "font-medium",
              )}
            >
              {state === "done" ? (
                <CircleCheck className="size-4 text-success" strokeWidth={1.75} aria-hidden="true" />
              ) : state === "current" ? (
                <LoaderCircle
                  className="size-4 animate-spin text-primary motion-reduce:animate-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : (
                <Circle className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              {stageLabel(stage)}
              {index < stages.length - 1 && (
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              )}
            </li>
          )
        })}
      </ol>
      <ProgressBar value={run.total ? run.current / run.total : 0} label={t("{stage}: ход", { stage: stageLabel(run.stage) })} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
        {run.total ? (
          <span className="tabular-nums">{t("{current} из {total}", { current: run.current, total: run.total })}</span>
        ) : (
          <span>{t("Считаю файлы...")}</span>
        )}
        {eta !== null && <span className="tabular-nums">{t("осталось ~{duration}", { duration: formatDuration(eta) })}</span>}
        <span>{t("Групп разобрано: {count}", { count: run.groups.length })}</span>
        <Button size="sm" variant="outline" className="ml-auto" disabled={canceling} onClick={onCancel}>
          {canceling ? t("Прерываю...") : t("Прервать")}
        </Button>
      </div>
    </section>
  )
}
