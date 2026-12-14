import { LoaderCircle, Undo2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type Journal, type UndoCounts, useJournal, useUndoJournal } from "@/api/runs"
import { ErrorNotice } from "@/components/common/ErrorNotice"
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
import { Skeleton } from "@/components/ui/skeleton"
import { getLocale } from "@/i18n/locale"
import { useT } from "@/i18n/useT"
import { errorMessage } from "@/lib/errors"
import { formatRelative } from "@/lib/format"
import { journalCounts, journalSource, operationLabel, undoSummary } from "./journalLabels"
import { relativeTo } from "./runLabels"

const DATE_TIME = {
  ru: new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" }),
  en: new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeStyle: "short" }),
}

/** Полная дата и время прогона на языке интерфейса. */
function dateTime(): Intl.DateTimeFormat {
  return getLocale() === "en" ? DATE_TIME.en : DATE_TIME.ru
}
/** Порция операций: тысяча строк разом заметна на слабой машине. */
const PAGE = 100

/** Операции прогона и откат: сначала сухой прогон со счётчиками, потом выполнение. */
export function JournalDetail({ journal }: { journal: Journal }) {
  const t = useT()
  const detail = useJournal(journal.name)
  const undo = useUndoJournal()
  const [preview, setPreview] = useState<UndoCounts | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const counts = journalCounts(journal)
  const root = journal.root ?? ""

  const check = () =>
    undo
      .mutateAsync({ name: journal.name, dryRun: true })
      .then(setPreview, (error: unknown) => toast.error(errorMessage(error, t("Не удалось проверить откат"))))
  const confirm = () => {
    // Откат большого прогона идёт долго: подтверждение не висит, ход виден на кнопке.
    setPreview(null)
    undo.mutateAsync({ name: journal.name, dryRun: false }).then(
      (result) => {
        toast.success(
          result.errors
            ? t("Прогон отменён, не получилось: {count}", { count: result.errors })
            : t("Прогон отменён: файлы вернулись на места"),
        )
      },
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось отменить прогон"))),
    )
  }

  return (
    <aside
      aria-label={t("Операции прогона")}
      className="sticky top-0 grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4"
    >
      <header className="grid grid-cols-1 gap-1">
        <p className="text-caption font-medium text-muted-foreground">{journalSource(journal.source)}</p>
        <h2 className="truncate text-subtitle font-semibold">{journal.title ?? journal.name}</h2>
        <p className="text-caption text-muted-foreground" title={journal.name}>
          {dateTime().format(new Date(journal.created_at))}
        </p>
      </header>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <Stat label={t("Перемещено")} value={counts.moved} />
        <Stat label={t("Теги")} value={counts.tagged} />
        <Stat label={t("Обложки")} value={counts.covers} />
      </dl>
      {journal.undone_at ? (
        <p className="flex items-center gap-2 text-small text-muted-foreground">
          <Undo2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          {t("Отменён {when}", { when: formatRelative(journal.undone_at) })}
        </p>
      ) : (
        <Button variant="outline" disabled={undo.isPending} onClick={() => void check()}>
          {undo.isPending ? <LoaderCircle className="animate-spin" /> : <Undo2 />}
          {t("Отменить прогон")}
        </Button>
      )}
      <section className="grid grid-cols-1 gap-2">
        <h3 className="text-small font-semibold">{t("Операции")}</h3>
        {detail.isPending ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : detail.isError ? (
          <ErrorNotice error={detail.error} onRetry={() => void detail.refetch()} />
        ) : (
          <>
            <ol aria-label={t("Операции")} className="grid max-h-[50vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 text-caption">
              {detail.data.entries.slice(0, limit).map((entry, index) => (
                <li key={index} className="grid grid-cols-1 gap-0.5">
                  <span className="font-medium">{operationLabel(entry.op)}</span>
                  <span className="break-all font-mono text-muted-foreground">
                    {entry.op === "move"
                      ? `${relativeTo(entry.src ?? "", root)} -> ${relativeTo(entry.dst ?? "", root)}`
                      : relativeTo(entry.path ?? "", root)}
                  </span>
                </li>
              ))}
            </ol>
            {detail.data.entries.length > limit && (
              <Button variant="outline" size="sm" className="justify-self-center" onClick={() => setLimit(limit + PAGE)}>
                {t("Показать ещё ({count})", { count: detail.data.entries.length - limit })}
              </Button>
            )}
            {detail.data.truncated && (
              <p className="text-caption text-muted-foreground">{t("Показаны первые 1000 операций")}</p>
            )}
          </>
        )}
      </section>
      <AlertDialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Отменить прогон?")}</AlertDialogTitle>
            <AlertDialogDescription>{preview ? undoSummary(preview) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Не отменять")}</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirm}>
              {t("Отменить прогон")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted/50 px-1 py-1.5">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-subtitle font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
