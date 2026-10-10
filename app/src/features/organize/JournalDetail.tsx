import { Undo2 } from "lucide-react"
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
import { formatRelative } from "@/lib/format"
import { journalCounts, journalSource, operationLabel, undoSummary } from "./journalLabels"
import { relativeTo } from "./runLabels"

const DATE_TIME = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" })

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** Операции прогона и откат: сначала сухой прогон со счётчиками, потом выполнение. */
export function JournalDetail({ journal }: { journal: Journal }) {
  const detail = useJournal(journal.name)
  const undo = useUndoJournal()
  const [preview, setPreview] = useState<UndoCounts | null>(null)
  const counts = journalCounts(journal)
  const root = journal.root ?? ""

  const check = () =>
    undo
      .mutateAsync({ name: journal.name, dryRun: true })
      .then(setPreview, (error: unknown) => toast.error(message(error, "Не удалось проверить откат")))
  const confirm = () =>
    undo.mutateAsync({ name: journal.name, dryRun: false }).then(
      (result) => {
        setPreview(null)
        toast.success(
          result.errors ? `Прогон отменён, не получилось: ${result.errors}` : "Прогон отменён: файлы вернулись на места",
        )
      },
      (error: unknown) => toast.error(message(error, "Не удалось отменить прогон")),
    )

  return (
    <aside
      aria-label="Операции прогона"
      className="sticky top-0 grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4"
    >
      <header className="grid grid-cols-1 gap-1">
        <p className="text-caption font-medium text-muted-foreground">{journalSource(journal.source)}</p>
        <h2 className="truncate text-subtitle font-semibold">{journal.title ?? journal.name}</h2>
        <p className="text-caption text-muted-foreground" title={journal.name}>
          {DATE_TIME.format(new Date(journal.created_at))}
        </p>
      </header>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Перемещено" value={counts.moved} />
        <Stat label="Теги" value={counts.tagged} />
        <Stat label="Обложки" value={counts.covers} />
      </dl>
      {journal.undone_at ? (
        <p className="flex items-center gap-2 text-small text-muted-foreground">
          <Undo2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Отменён {formatRelative(journal.undone_at)}
        </p>
      ) : (
        <Button variant="outline" disabled={undo.isPending} onClick={() => void check()}>
          <Undo2 />
          Отменить прогон
        </Button>
      )}
      <section className="grid grid-cols-1 gap-2">
        <h3 className="text-small font-semibold">Операции</h3>
        {detail.isPending ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : detail.isError ? (
          <ErrorNotice error={detail.error} onRetry={() => void detail.refetch()} />
        ) : (
          <>
            <ol aria-label="Операции" className="grid max-h-[50vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 text-caption">
              {detail.data.entries.map((entry, index) => (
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
            {detail.data.truncated && (
              <p className="text-caption text-muted-foreground">Показаны первые 1000 операций</p>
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
            <AlertDialogTitle>Отменить прогон?</AlertDialogTitle>
            <AlertDialogDescription>{preview ? undoSummary(preview) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Не отменять</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={undo.isPending}
              onClick={(event) => {
                event.preventDefault()
                void confirm()
              }}
            >
              Отменить прогон
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted/50 px-2 py-1.5">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-subtitle font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
