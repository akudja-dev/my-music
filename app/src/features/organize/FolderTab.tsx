import { CircleAlert, CircleCheck, Info, LoaderCircle, Plus, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { type Run, useCancelRun, useDisposeRun, useRun, useRuns, useStartRun } from "@/api/runs"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"
import { FILES, countLabel, formatRelative } from "@/lib/format"
import { useCurrentRun } from "@/stores/currentRun"
import { RunPlan } from "./RunPlan"
import { RunProgress } from "./RunProgress"
import { RunSetup } from "./RunSetup"
import { modeLabel, runStateLabel } from "./runLabels"
import { errorMessage } from "@/lib/errors"

/** Сообщения разбора, которые не сбой: показываются без знака предупреждения. */
const CALM_CODES = new Set(["caa_unavailable"])

/** Вкладка «Разбор папки»: настройка, ход анализа и план выбранного разбора. */
export function FolderTab() {
  const t = useT()
  const runId = useCurrentRun((state) => state.runId)
  const setup = useCurrentRun((state) => state.setup)
  const open = useCurrentRun((state) => state.open)
  const startOver = useCurrentRun((state) => state.startOver)
  const runs = useRuns()
  const start = useStartRun()
  const cancel = useCancelRun()
  const dispose = useDisposeRun()
  // Открытый разбор, иначе последний из бэкенда: так разбор переживает переход между вкладками и перезагрузку.
  const activeId = runId ?? (setup ? null : (runs.data?.[0]?.id ?? null))
  const run = useRun(activeId)
  const waiting = (activeId === null && !setup && runs.isPending) || (activeId !== null && run.isPending)
  const slow = useDelayedFlag(waiting, 300)

  const restart = (current: string | null) => {
    if (current) dispose.mutate(current)
    startOver()
  }

  if (waiting) return slow ? <FolderSkeleton /> : null
  if (activeId === null) {
    return (
      <RunSetup
        pending={start.isPending}
        onStart={(settings) =>
          void start.mutateAsync(settings).then(
            (created) => open(created.id),
            (error: unknown) => toast.error(errorMessage(error, t("Не удалось начать разбор"))),
          )
        }
      />
    )
  }
  if (run.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
        <CircleAlert className="size-5 text-destructive" strokeWidth={1.75} aria-hidden="true" />
        <p className="flex-1 text-small">{run.error.message}</p>
        <Button variant="outline" onClick={() => restart(null)}>
          <Plus />
          {t("Новый разбор")}
        </Button>
      </div>
    )
  }
  const data = run.data
  if (!data) return null
  const analyzing = data.state === "analyzing"
  const warnings = data.problems.filter((problem) => !problem.fatal)

  return (
    <div className="grid grid-cols-1 gap-4">
      <RunHeader run={data} onRestart={() => restart(data.id)} />
      {analyzing && <RunProgress run={data} canceling={cancel.isPending} onCancel={() => cancel.mutate(data.id)} />}
      {data.state === "failed" && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-destructive/8 px-3 py-2 text-small">
          <CircleAlert className="size-4 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
          {data.error ?? t("Разбор не удался")}
        </p>
      )}
      {warnings.length > 0 && (
        <ul aria-label={t("Предупреждения")} className="grid grid-cols-1 gap-1">
          {warnings.map((problem) => (
            <li key={`${problem.code}:${problem.message}`} className="flex items-start gap-2 text-small text-muted-foreground">
              {CALM_CODES.has(problem.code) ? (
                <Info className="mt-0.5 size-4 shrink-0 text-info" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
              )}
              {problem.message}
            </li>
          ))}
        </ul>
      )}
      {data.unreadable.length > 0 && (
        <details className="rounded-xl border border-border bg-card px-3 py-2 text-small">
          <summary className="cursor-pointer text-muted-foreground">
            {t("Не прочитано: {count}", { count: countLabel(data.unreadable.length, FILES) })}
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-0.5 font-mono text-caption text-muted-foreground">
            {data.unreadable.map((path) => (
              <li key={path} className="truncate" title={path}>
                {path}
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.state !== "failed" && <RunPlan run={data} canApply={!analyzing} />}
    </div>
  )
}

function RunHeader({ run, onRestart }: { run: Run; onRestart: () => void }) {
  const t = useT()
  const tone = run.state === "ready" ? "success" : run.state === "failed" ? "destructive" : run.state === "canceled" ? "muted" : "primary"
  const icon = run.state === "ready" ? CircleCheck : run.state === "analyzing" ? LoaderCircle : CircleAlert
  return (
    <header className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-small" title={run.root}>
          {run.root}
        </p>
        <p className="text-caption text-muted-foreground">
          {t("{mode}, начат {when}", { mode: modeLabel(run.mode), when: formatRelative(run.created_at) })}
        </p>
      </div>
      <StatusBadge tone={tone} icon={icon} spin={run.state === "analyzing"}>
        {runStateLabel(run.state)}
      </StatusBadge>
      <Button variant="outline" onClick={onRestart}>
        <Plus />
        {t("Новый разбор")}
      </Button>
    </header>
  )
}

function FolderSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Загружаю разбор")} className="grid grid-cols-1 gap-3">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-20 rounded-xl" />
    </div>
  )
}
