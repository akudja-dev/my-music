import { ListMusic } from "lucide-react"
import { toast } from "sonner"
import { isActiveJob } from "@/api/cache"
import { useClearFinished, useJobs } from "@/api/jobs"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"
import { JOBS, countLabel } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"
import { JobCard } from "./JobCard"
import { errorMessage } from "@/lib/errors"

/** Вкладка «Активные»: задания очереди, пока их не очистили. */
export function ActiveJobs() {
  const t = useT()
  const jobs = useJobs()
  const clear = useClearFinished()
  const navigate = useNavigation((state) => state.navigate)
  const slow = useDelayedFlag(jobs.isPending, 300)

  if (jobs.isPending) return slow ? <JobsSkeleton /> : null
  if (jobs.isError) return <ErrorNotice error={jobs.error} onRetry={() => void jobs.refetch()} />
  if (!jobs.data.length) {
    return (
      <EmptyState
        icon={ListMusic}
        title={t("Очередь пуста")}
        description={t("Поставленные загрузки появятся здесь, а скачанное останется в истории")}
        action={<Button onClick={() => navigate("download")}>{t("Перейти к загрузке")}</Button>}
      />
    )
  }

  const active = jobs.data.filter(isActiveJob).length
  const finished = jobs.data.length - active
  const failed = jobs.data.filter((job) => job.state === "failed" || job.state === "partial").length
  const summary = active
    ? t("{jobs} в работе", { jobs: countLabel(active, JOBS) })
    : failed
      ? t("С ошибками: {jobs}", { jobs: countLabel(failed, JOBS) })
      : t("Всё скачано")
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className="text-small text-muted-foreground">{summary}</p>
        {finished > 0 && (
          <Button
            variant="ghost"
            size="sm"
            disabled={clear.isPending}
            onClick={() =>
              clear.mutate(undefined, {
                onSuccess: (result) => toast.success(t("Убрано из списка: {count}", { count: result.removed })),
                onError: (error) => toast.error(errorMessage(error, t("Не удалось очистить"))),
              })
            }
          >
            {t("Очистить завершённые")}
          </Button>
        )}
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {jobs.data.map((job) => (
          <JobCard key={job.id} job={job} />
        ))}
      </div>
    </div>
  )
}

function JobsSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Загружаю очередь")} className="grid grid-cols-1 gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-xl border border-border p-3">
          <Skeleton className="size-14 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}
