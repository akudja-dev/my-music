import { ChevronDown, CircleHelp, FolderOpen, type LucideIcon, Pause, Play, RotateCw, Trash2, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type JobCommand, useJobCommand, useRemoveJob } from "@/api/jobs"
import type { Job } from "@/api/types"
import { CoverArt } from "@/components/common/CoverArt"
import { IconAction } from "@/components/common/IconAction"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { useT } from "@/i18n/useT"
import { TRACKS, countLabel, formatDuration, formatRelative, formatSpeed } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { ItemError } from "./ItemError"
import { JobItems } from "./JobItems"
import { type JobAction, jobActions, jobStatus, revealTarget, transferStats } from "./status"
import { errorMessage } from "@/lib/errors"

const ACTIONS: Record<Exclude<JobAction, "decide">, { label: string; icon: LucideIcon }> = {
  pause: { label: "Пауза", icon: Pause },
  resume: { label: "Продолжить", icon: Play },
  cancel: { label: "Отменить", icon: X },
  retry: { label: "Повторить", icon: RotateCw },
  reveal: { label: "Показать в проводнике", icon: FolderOpen },
  remove: { label: "Убрать из списка", icon: Trash2 },
}

/** Карточка задания: обложка, статус, прогресс, скорость, действия; плейлист раскрывается до треков. */
export function JobCard({ job }: { job: Job }) {
  const t = useT()
  const status = jobStatus(job)
  const stats = transferStats(job)
  const command = useJobCommand()
  const remove = useRemoveJob()
  const navigate = useNavigation((state) => state.navigate)
  const [open, setOpen] = useState(false)
  const playlist = job.kind === "playlist"
  const inFlight = job.state === "queued" || job.state === "running" || job.state === "paused"
  const failure = playlist ? null : (job.items.find((item) => item.state === "failed" && item.error)?.error ?? null)
  const busy = command.isPending || remove.isPending

  const send = (name: JobCommand) =>
    command.mutate({ id: job.id, command: name }, { onError: (error) => toast.error(errorMessage(error, t("Действие не удалось"))) })

  const perform = (action: JobAction) => {
    switch (action) {
      case "pause":
      case "resume":
      case "cancel":
      case "retry":
        send(action)
        return
      case "remove":
        remove.mutate(job.id, { onError: (error) => toast.error(errorMessage(error, t("Действие не удалось"))) })
        return
      case "reveal": {
        const path = revealTarget(job)
        if (path) void revealPath(path).catch((error: unknown) => toast.error(errorMessage(error, t("Действие не удалось"))))
        return
      }
      case "decide":
        navigate("organize", "decisions")
    }
  }

  return (
    <article aria-label={job.title} className="p-3 animate-rise-in">
      <div className="flex items-center gap-3">
        <CoverArt src={job.thumbnail} rounded="lg" className="size-14" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="truncate font-medium">{job.title}</h3>
            {playlist && (
              <Badge variant="outline" className="shrink-0 font-normal">
                {t(job.mode === "album" ? "Альбом" : "Плейлист")}, {countLabel(job.counts.total, TRACKS)}
              </Badge>
            )}
          </div>
          {job.subtitle && <p className="truncate text-small text-muted-foreground">{job.subtitle}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
            <StatusBadge tone={status.tone} icon={status.icon} spin={status.spin}>
              {status.label}
            </StatusBadge>
            {stats.speed !== null && <span className="tabular-nums">{formatSpeed(stats.speed)}</span>}
            {stats.eta !== null && <span className="tabular-nums">{t("осталось {duration}", { duration: formatDuration(stats.eta) })}</span>}
            <span>{formatRelative(job.created_at)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {jobActions(job).map((action) =>
            action === "decide" ? (
              <Button key={action} size="sm" onClick={() => perform(action)}>
                <CircleHelp />
                {t("Перейти к решению")}
              </Button>
            ) : (
              <IconAction
                key={action}
                label={t(ACTIONS[action].label)}
                icon={ACTIONS[action].icon}
                disabled={busy}
                onClick={() => perform(action)}
              />
            ),
          )}
        </div>
      </div>
      {inFlight && (
        <ProgressBar
          value={job.progress}
          label={t("Прогресс: {title}", { title: job.title })}
          tone={job.state === "paused" ? "muted" : "primary"}
          className="mt-3"
        />
      )}
      {failure && <ItemError error={failure} onRetry={() => send("retry")} />}
      {playlist && (
        <Collapsible open={open} onOpenChange={setOpen} className="mt-2">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
              <ChevronDown className={cn("transition-transform duration-180", open && "rotate-180")} />
              {t("Треки ({count})", { count: job.counts.total })}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <JobItems job={job} />
          </CollapsibleContent>
        </Collapsible>
      )}
    </article>
  )
}
