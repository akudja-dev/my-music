import { Skeleton } from "@/components/ui/skeleton"
import { useT } from "@/i18n/useT"

/** Скелетон превью: появляется, только если проба идёт дольше 300 мс. */
export function PreviewSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Загружаю превью")} className="animate-rise-in">
      <div className="flex flex-col gap-6 rounded-2xl border border-border p-6 sm:flex-row sm:items-end">
        <Skeleton className="size-60 rounded-xl" />
        <div className="flex flex-1 flex-col gap-3 pb-1">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-5 w-1/3" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  )
}
