import { Check, LoaderCircle, Search } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { toast } from "sonner"
import type { Choice, Group } from "@/api/organize"
import { type Run, useApplyRun, useResolveInRun } from "@/api/runs"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { errorMessage } from "@/lib/errors"
import { FILES, GROUPS, countLabel } from "@/lib/format"
import { RunDecisionDialog } from "./RunDecisionDialog"
import { RunGroupCard } from "./RunGroupCard"
import { GROUP_STATUS_ORDER, groupMatches, groupStatus, preselected, selectable, selectionTotals } from "./runLabels"
import { toastWithUndo } from "./undo"

/** Порция карточек: у сотен групп список не тормозит. */
const PAGE = 50
const ALL = "all"
// Фильтр второго уровня: выбранный заметен, но не спорит с вкладками и кнопкой «Применить».
const SELECTED = "px-2.5 data-[state=on]:bg-foreground/20 data-[state=on]:font-semibold data-[state=on]:text-foreground"

interface RunPlanProps {
  run: Run
  /** Применять можно, когда разбор закончился или прерван. */
  canApply: boolean
}

/** План разбора: сводка и фильтры, группы с отметками, панель «Применить выбранное». */
export function RunPlan({ run, canApply }: RunPlanProps) {
  const resolve = useResolveInRun(run.id)
  const apply = useApplyRun(run.id)
  const [status, setStatus] = useState<string>(ALL)
  const [search, setSearch] = useState("")
  const [limit, setLimit] = useState(PAGE)
  // Только то, что пользователь отметил или снял сам; остальное отмечено по статусу группы.
  const [marks, setMarks] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const [deciding, setDeciding] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const isSelected = useCallback(
    (group: Group) => selectable(group) && (marks.get(group.group_id) ?? preselected(group)),
    [marks],
  )
  // Разбор шлёт прогресс постоянно: без мемоизации каждый тик пересчитывает
  // сводку и фильтры по всем группам и перерисовывает все карточки.
  const totals = useMemo(() => selectionTotals(run.groups, isSelected), [run.groups, isSelected])
  const visible = useMemo(
    () => run.groups.filter((group) => groupMatches(group, status === ALL ? null : status, search)),
    [run.groups, status, search],
  )
  const counts = useMemo(() => {
    const result = new Map<string, number>()
    for (const group of run.groups) result.set(group.status, (result.get(group.status) ?? 0) + 1)
    return result
  }, [run.groups])
  const decidingGroup = useMemo(
    () => run.groups.find((group) => group.group_id === deciding) ?? null,
    [run.groups, deciding],
  )

  const mark = useCallback((groupId: string, on: boolean) => {
    setMarks((current) => new Map(current).set(groupId, on))
  }, [])
  const decide = useCallback((groupId: string) => setDeciding(groupId), [])
  const choose = (choice: Choice) => {
    if (!deciding) return
    resolve.mutateAsync({ groupId: deciding, choice }).then(
      () => setDeciding(null),
      (error: unknown) => toast.error(errorMessage(error, "Не удалось применить выбор")),
    )
  }
  const confirm = () => {
    const ids = run.groups.filter(isSelected).map((group) => group.group_id)
    // Применение идёт минутами: подтверждение не висит, ход виден на кнопке и в шапке.
    setConfirming(false)
    apply.mutateAsync(ids).then(
      (result) => {
        toastWithUndo(
          `Применено: ${countLabel(result.applied.length, GROUPS)}, перемещено ${countLabel(result.files_moved, FILES)}`,
          result.journal,
        )
        if (result.missing.length) {
          toast.warning(`Пропущено: ${countLabel(result.missing.length, GROUPS)}, файлов уже нет на месте`)
        }
        if (result.cancelled) toast.info("Применение прервано, остальное осталось как было")
      },
      (error: unknown) => toast.error(errorMessage(error, "Не удалось применить план")),
    )
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Статус"
          value={status}
          onValueChange={(value) => {
            if (!value) return
            setStatus(value)
            setLimit(PAGE)
          }}
        >
          <ToggleGroupItem value={ALL} aria-label={`Все: ${run.groups.length}`} className={SELECTED}>
            Все {run.groups.length}
          </ToggleGroupItem>
          {/* Выбранный фильтр не пропадает, даже когда его группы закончились: решённая спорная уходит в «Выбрано». */}
          {GROUP_STATUS_ORDER.filter((key) => counts.has(key) || key === status).map((key) => (
            <ToggleGroupItem
              key={key}
              value={key}
              aria-label={`${groupStatus(key).label}: ${counts.get(key) ?? 0}`}
              className={SELECTED}
            >
              {groupStatus(key).label} {counts.get(key) ?? 0}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Поиск в плане"
            placeholder="Группа или папка"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setLimit(PAGE)
            }}
            className="pl-8"
          />
        </div>
      </div>

      {visible.length ? (
        <div className="grid grid-cols-1 gap-3">
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {visible.slice(0, limit).map((group) => (
              <RunGroupCard
                key={group.group_id}
                group={group}
                root={run.root}
                selected={isSelected(group)}
                onToggle={mark}
                onDecide={decide}
              />
            ))}
          </div>
          {visible.length > limit && (
            <Button variant="outline" className="justify-self-center" onClick={() => setLimit(limit + PAGE)}>
              Показать ещё
            </Button>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-small text-muted-foreground">
          {!run.groups.length
            ? "Группы появятся по мере разбора"
            : status !== ALL && !counts.has(status)
              ? "В этом фильтре групп не осталось"
              : "Ничего не нашлось"}
        </p>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-popover/95 p-2.5 shadow-lg backdrop-blur">
        <p className="text-small text-muted-foreground">
          {totals.groups
            ? `Выбрано: ${countLabel(totals.groups, GROUPS)}. Переедет файлов: ${totals.moved}, теги: ${totals.tagged}, обложки: ${totals.covers}`
            : "Ничего не выбрано"}
          {!canApply && ". Применить можно, когда разбор закончится"}
        </p>
        <Button
          className="ml-auto"
          disabled={!canApply || !totals.groups || apply.isPending}
          onClick={() => setConfirming(true)}
        >
          {apply.isPending ? <LoaderCircle className="animate-spin" /> : <Check />}
          Применить выбранное ({countLabel(totals.files, FILES)})
        </Button>
      </div>

      <RunDecisionDialog
        group={decidingGroup}
        pending={resolve.isPending}
        onOpenChange={(open) => {
          if (!open) setDeciding(null)
        }}
        onChoose={choose}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Применить план?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Групп: ${totals.groups}. Переедет файлов: ${totals.moved}, теги изменятся у ${totals.tagged}, обложки получат ${totals.covers}. Отменить можно из тоста или в журнале.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Не применять</AlertDialogCancel>
            <AlertDialogAction onClick={confirm}>Применить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
