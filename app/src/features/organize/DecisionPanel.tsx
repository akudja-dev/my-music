import { Check, FolderOpen, LoaderCircle, SkipForward } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type Choice, useDecision, useResolveDecision } from "@/api/organize"
import type { DecisionSummary } from "@/api/types"
import { isInteractiveTarget } from "@/app/useGlobalHotkeys"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
import { Kbd } from "@/components/common/Kbd"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { type HotkeyMap, useHotkeys } from "@/hooks/useHotkeys"
import { useT } from "@/i18n/useT"
import { FILES, countLabel } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { CandidateCard } from "./CandidateCard"
import { GroupFiles } from "./GroupFiles"
import { MappingTable } from "./MappingTable"
import { ReleaseDialog } from "./ReleaseDialog"
import { toastWithUndo } from "./undo"
import { errorMessage } from "@/lib/errors"

const MAX_CANDIDATES = 5

interface DecisionPanelProps {
  summary: DecisionSummary
  /** Перейти к соседней группе: -1 вверх, 1 вниз. */
  onMove: (step: number) => void
}

function onCandidate(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[data-candidate]") !== null
}

/** Решение по спорной группе: файлы, кандидаты, сопоставление и действия с клавишами 1-5, Enter, S, стрелки. */
export function DecisionPanel({ summary, onMove }: DecisionPanelProps) {
  const t = useT()
  const detail = useDecision(summary.group_id)
  const resolve = useResolveDecision()
  const [picked, setPicked] = useState(0)
  const [manual, setManual] = useState(false)
  const slow = useDelayedFlag(detail.isPending, 300)
  const candidates = detail.data?.alternatives.slice(0, MAX_CANDIDATES) ?? []
  const chosen = candidates[picked] ?? null

  // Обещание, а не колбэки mutate: панель размонтируется, как только группа уйдёт из списка.
  const decide = (choice: Choice, done: string) => {
    if (resolve.isPending) return
    resolve.mutateAsync({ groupId: summary.group_id, choice }).then(
      (result) => {
        setManual(false)
        toastWithUndo(done, result.journal)
      },
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось применить решение"))),
    )
  }
  const apply = () => {
    if (chosen) {
      decide(
        { kind: "release", value: chosen.release_id },
        t("«{title}» в библиотеке как «{release}»", { title: summary.title, release: chosen.title }),
      )
    }
  }
  const skip = () =>
    decide(
      { kind: "skip" },
      t("«{title}» пропущено и запомнено: файлы остались во входящих", { title: summary.title }),
    )

  const hotkeys: HotkeyMap = {
    Enter: (event) => {
      if (isInteractiveTarget(event.target) && !onCandidate(event.target)) return false
      apply()
    },
    KeyS: skip,
    ArrowDown: () => onMove(1),
    ArrowUp: () => onMove(-1),
  }
  for (let index = 0; index < MAX_CANDIDATES; index += 1) {
    const pick = () => {
      if (index < candidates.length) setPicked(index)
    }
    hotkeys[`Digit${index + 1}`] = pick
    hotkeys[`Numpad${index + 1}`] = pick
  }
  useHotkeys(hotkeys, !manual)

  if (detail.isPending) return slow ? <PanelSkeleton /> : null
  if (detail.isError) return <ErrorNotice error={detail.error} onRetry={() => void detail.refetch()} />
  const group = detail.data

  return (
    <section aria-labelledby="decision-title" className="grid grid-cols-1 gap-6">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="decision-title" className="truncate text-title font-semibold">
            {summary.title}
          </h2>
          <p className="mt-1 text-small text-muted-foreground">
            {t("{count} во входящих", { count: countLabel(group.files.length, FILES) })}
            {group.reason ? `: ${group.reason}` : ""}
          </p>
        </div>
        <IconAction
          label={t("Показать в проводнике")}
          icon={FolderOpen}
          onClick={() => void revealPath(group.files[0]?.path ?? group.source_dir)}
        />
      </header>
      <div className="grid grid-cols-1 items-start gap-6 2xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-labelledby="decision-files" className="grid grid-cols-1 gap-2">
          <h3 id="decision-files" className="text-subtitle font-semibold">
            {t("Файлы")}
          </h3>
          <GroupFiles files={group.files} />
        </section>
        <section aria-labelledby="decision-candidates" className="grid grid-cols-1 gap-2">
          <h3 id="decision-candidates" className="text-subtitle font-semibold">
            {t("Кандидаты")}
          </h3>
          {candidates.length ? (
            <div className="grid grid-cols-1 gap-2">
              {candidates.map((candidate, index) => (
                <CandidateCard
                  key={candidate.release_id}
                  candidate={candidate}
                  index={index}
                  selected={index === picked}
                  onSelect={() => setPicked(index)}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border p-4 text-small text-muted-foreground">
              {t("Кандидатов нет: укажите релиз вручную или пропустите группу.")}
            </p>
          )}
        </section>
      </div>
      {chosen && (
        <section aria-labelledby="decision-mapping" className="grid grid-cols-1 gap-2">
          <h3 id="decision-mapping" className="text-subtitle font-semibold">
            {t("Сопоставление с «{title}»", { title: chosen.title })}
          </h3>
          <MappingTable files={group.files} candidate={chosen} />
        </section>
      )}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-popover/95 p-2.5 shadow-lg backdrop-blur">
        <Button disabled={!chosen || resolve.isPending} onClick={apply}>
          {resolve.isPending ? <LoaderCircle className="animate-spin" /> : <Check />}
          {t("Применить")}
          <Kbd className="border-primary-foreground/25 bg-primary-foreground/15 text-primary-foreground">Enter</Kbd>
        </Button>
        <Button variant="outline" disabled={resolve.isPending} onClick={skip}>
          <SkipForward />
          {t("Пропустить")}
          <Kbd>S</Kbd>
        </Button>
        <Button variant="ghost" disabled={resolve.isPending} onClick={() => setManual(true)}>
          {t("Указать релиз...")}
        </Button>
        <p className="ml-auto hidden items-center gap-1 text-caption text-muted-foreground xl:flex">
          <Kbd>1</Kbd>-<Kbd>5</Kbd> {t("кандидат")}, <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> {t("группы")}
        </p>
      </div>
      <ReleaseDialog
        open={manual}
        onOpenChange={setManual}
        description={t("Релиз для «{title}»: файлы лягут по его трекам и тегам.", { title: summary.title })}
        pending={resolve.isPending}
        onSubmit={(releaseId) =>
          decide(
            { kind: "musicbrainz", value: releaseId },
            t("«{title}» в библиотеке по указанному релизу", { title: summary.title }),
          )
        }
      />
    </section>
  )
}

function PanelSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Разбираю группу")} className="grid grid-cols-1 gap-4">
      <Skeleton className="h-7 w-2/3" />
      <div className="grid grid-cols-1 gap-2">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-[74px] rounded-xl" />
        ))}
      </div>
    </div>
  )
}
