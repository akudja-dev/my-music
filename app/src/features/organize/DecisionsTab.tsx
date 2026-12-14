import { CircleCheck } from "lucide-react"
import { useState } from "react"
import { useDecisions } from "@/api/queries"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { DecisionList } from "./DecisionList"
import { DecisionPanel } from "./DecisionPanel"

interface Selection {
  id: string | null
  /** Место в списке: когда группа решена и ушла, на её место встаёт следующая. */
  index: number
}

/** Вкладка «Требует решения»: список спорных групп и панель решения по выбранной. */
export function DecisionsTab() {
  const t = useT()
  const decisions = useDecisions()
  const setTab = useNavigation((state) => state.setTab)
  const [selection, setSelection] = useState<Selection>({ id: null, index: 0 })
  const slow = useDelayedFlag(decisions.isPending, 300)

  if (decisions.isPending) return slow ? <DecisionsSkeleton /> : null
  if (decisions.isError) return <ErrorNotice error={decisions.error} onRetry={() => void decisions.refetch()} />
  const list = decisions.data
  if (!list.length) {
    return (
      <EmptyState
        icon={CircleCheck}
        title={t("Решать нечего")}
        description={t("Здесь появятся загрузки, для которых нашлось несколько похожих релизов")}
        action={
          <Button variant="outline" onClick={() => setTab("organize", "inbox")}>
            {t("Открыть входящие")}
          </Button>
        }
      />
    )
  }

  const current =
    list.find((item) => item.group_id === selection.id) ?? list[Math.min(selection.index, list.length - 1)]
  const position = list.indexOf(current)
  const select = (index: number) => {
    const item = list[index]
    if (item) setSelection({ id: item.group_id, index })
  }

  return (
    <div className="grid grid-cols-[320px_minmax(0,1fr)] items-start gap-6">
      <DecisionList
        items={list}
        selectedId={current.group_id}
        onSelect={(groupId) => select(list.findIndex((item) => item.group_id === groupId))}
      />
      <DecisionPanel key={current.group_id} summary={current} onMove={(step) => select(position + step)} />
    </div>
  )
}

function DecisionsSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Загружаю решения")} className="grid grid-cols-[320px_minmax(0,1fr)] gap-6">
      <div className="grid grid-cols-1 gap-1">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-14 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}
