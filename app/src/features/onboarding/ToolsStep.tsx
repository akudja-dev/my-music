import { useTools } from "@/api/settings"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Skeleton } from "@/components/ui/skeleton"
import { ToolRow } from "@/features/settings/ToolRow"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"

/** Шаг «Инструменты»: какие программы найдены, недостающие ставятся одной кнопкой. */
export function ToolsStep() {
  const t = useT()
  const tools = useTools()
  const slow = useDelayedFlag(tools.isPending, 300)

  return (
    <>
      <p className="text-body">
        {t(
          "Для загрузки нужны ffmpeg и JS-рантайм, для опознания по звуку fpcalc. Приложение поставит их само в свою папку.",
        )}
      </p>
      {tools.isPending ? (
        slow && <Skeleton className="h-40 rounded-xl" />
      ) : tools.isError ? (
        <ErrorNotice error={tools.error} onRetry={() => void tools.refetch()} />
      ) : (
        <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card px-4 py-3">
          {tools.data.tools.map((status) => (
            <ToolRow key={status.name} status={status} busy={tools.data.installing.includes(status.name)} />
          ))}
        </div>
      )}
    </>
  )
}
