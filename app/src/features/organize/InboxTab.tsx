import { Check, Disc3, Fingerprint, Inbox, RefreshCw, ScanSearch, Search, Trash2, X } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import {
  type IdentifyMode,
  type InboxFile,
  type MoveResult,
  useAcceptAsIs,
  useAssignRelease,
  useInbox,
  useReidentify,
  useTrash,
} from "@/api/organize"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { t as translate } from "@/i18n"
import { useT } from "@/i18n/useT"
import { errorMessage } from "@/lib/errors"
import { FILES, countLabel } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"
import { type InboxAction, InboxRow } from "./InboxRow"
import { canAcceptAsIs, inboxMatchesNeedle, inboxNeedle } from "./labels"
import { ReleaseDialog } from "./ReleaseDialog"
import { toastWithUndo } from "./undo"

/** Действие, ждущее диалога; bulk: над выбранными, после успеха выбор снимается. */
type Pending = { kind: "release" | "trash"; paths: string[]; bulk: boolean } | null

function failed(fallback: string) {
  return (error: unknown) => {
    toast.error(errorMessage(error, fallback))
    return false
  }
}

/** Итог перемещения: тост с откатом, если что-то легло в библиотеку, и первая ошибка, если были. */
function report(result: MoveResult, what: string): boolean {
  if (result.moved > 0)
    toastWithUndo(
      translate("{what}: {count} в библиотеке", { what, count: countLabel(result.moved, FILES) }),
      result.journal,
    )
  const [first, ...rest] = result.errors
  if (first) toast.error(rest.length ? translate("{first} (и ещё {count})", { first, count: rest.length }) : first)
  else if (result.moved === 0) toast.info(translate("{what}: ничего не перемещено", { what }))
  return result.moved > 0
}

/** Вкладка «Входящие»: неопознанные файлы с причиной, поиск, выбор и действия над выбранными. */
export function InboxTab() {
  const t = useT()
  const inbox = useInbox()
  const reidentify = useReidentify()
  const accept = useAcceptAsIs()
  const assign = useAssignRelease()
  const trash = useTrash()
  const navigate = useNavigation((state) => state.navigate)
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [pending, setPending] = useState<Pending>(null)
  const slow = useDelayedFlag(inbox.isPending, 300)
  const busy = reidentify.isPending || accept.isPending || assign.isPending || trash.isPending
  // Поиск не фильтрует список на каждую букву, а запрос нормализуется один раз.
  const needle = inboxNeedle(useDebouncedValue(search, 200))
  const files = useMemo(() => inbox.data ?? [], [inbox.data])
  const visible = useMemo(() => files.filter((file) => inboxMatchesNeedle(file, needle)), [files, needle])

  const run = {
    identify: (paths: string[], mode: IdentifyMode) =>
      reidentify.mutateAsync({ paths, mode }).then(() => {
        const what = mode === "fingerprint_only" ? t("Опознаю по отпечатку") : t("Опознаю заново")
        toast.info(t("{what}: {count}", { what, count: countLabel(paths.length, FILES) }, "inbox"))
        return true
      }, failed(t("Не удалось поставить опознание"))),
    accept: (paths: string[]) =>
      accept.mutateAsync(paths).then((result) => report(result, t("Принято как есть")), failed(t("Не удалось принять файлы"))),
    assign: (paths: string[], release: string) =>
      assign
        .mutateAsync({ paths, release })
        .then((result) => report(result, t("По указанному релизу")), failed(t("Не удалось применить релиз"))),
    trash: (paths: string[]) =>
      trash.mutateAsync(paths).then((result) => {
        toast.success(t("В корзине: {count}", { count: countLabel(result.trashed, FILES) }))
        return true
      }, failed(t("Не удалось убрать в корзину"))),
  }

  if (inbox.isPending) return slow ? <InboxSkeleton /> : null
  if (inbox.isError) return <ErrorNotice error={inbox.error} onRetry={() => void inbox.refetch()} />
  if (!files.length) {
    return (
      <EmptyState
        icon={Inbox}
        title={t("Во входящих пусто")}
        description={t(
          "Сюда попадают загрузки, которые не удалось опознать: их можно опознать заново, указать релиз или принять как есть",
        )}
        action={
          <Button variant="outline" onClick={() => navigate("download")}>
            {t("Перейти к загрузке")}
          </Button>
        }
      />
    )
  }

  const chosen = files.filter((file) => selected.has(file.path))
  const paths = chosen.map((file) => file.path)
  const acceptable = chosen.every(canAcceptAsIs)
  const shown = visible.filter((file) => selected.has(file.path)).length

  const clear = () => setSelected(new Set())
  const toggle = (path: string, on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      if (on) next.add(path)
      else next.delete(path)
      return next
    })
  const toggleVisible = (on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const file of visible) {
        if (on) next.add(file.path)
        else next.delete(file.path)
      }
      return next
    })
  const bulk = (outcome: Promise<boolean>) => void outcome.then((ok) => ok && clear())
  const finish = (outcome: Promise<boolean>, fromSelection: boolean) =>
    void outcome.then((ok) => {
      if (!ok) return
      setPending(null)
      if (fromSelection) clear()
    })
  const act = (file: InboxFile, action: InboxAction) => {
    const one = [file.path]
    if (action === "identify") void run.identify(one, "normal")
    else if (action === "fingerprint") void run.identify(one, "fingerprint_only")
    else if (action === "accept") void run.accept(one)
    else setPending({ kind: action, paths: one, bulk: false })
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      {chosen.length ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/6 px-3 py-2">
          <span className="mr-1 text-small font-medium">{t("Выбрано: {count}", { count: chosen.length })}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => bulk(run.identify(paths, "normal"))}>
            <ScanSearch />
            {t("Опознать заново")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => bulk(run.identify(paths, "fingerprint_only"))}
          >
            <Fingerprint />
            {t("По отпечатку")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => setPending({ kind: "release", paths, bulk: true })}
          >
            <Disc3 />
            {t("Указать релиз...")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || !acceptable}
            aria-describedby={acceptable ? undefined : "inbox-accept-reason"}
            onClick={() => bulk(run.accept(paths))}
          >
            <Check />
            {t("Принять как есть")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="text-destructive"
            disabled={busy}
            onClick={() => setPending({ kind: "trash", paths, bulk: true })}
          >
            <Trash2 />
            {t("В корзину")}
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={clear}>
            <X />
            {t("Снять выбор")}
          </Button>
          {!acceptable && (
            <p id="inbox-accept-reason" className="w-full text-caption text-muted-foreground">
              {t("Принять как есть можно, когда у каждого выбранного файла есть исполнитель и название")}
            </p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label={t("Поиск во входящих")}
              placeholder={t("Название, исполнитель или файл")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-8"
            />
          </div>
          <span className="text-small text-muted-foreground">{countLabel(files.length, FILES)}</span>
          <div className="ml-auto">
            <IconAction label={t("Перечитать входящие")} icon={RefreshCw} onClick={() => void inbox.refetch()} />
          </div>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-3 py-2 text-caption text-muted-foreground">
          <Checkbox
            aria-label={t("Выбрать все")}
            checked={shown === 0 ? false : shown === visible.length ? true : "indeterminate"}
            disabled={!visible.length}
            onCheckedChange={(value) => toggleVisible(value === true)}
          />
          <span>
            {search.trim()
              ? t("Найдено: {shown} из {total}", { shown: visible.length, total: files.length })
              : t("Все файлы во входящих")}
          </span>
        </div>
        {visible.length ? (
          <ul aria-label={t("Файлы во входящих")}>
            {visible.map((file) => (
              <InboxRow
                key={file.path}
                file={file}
                selected={selected.has(file.path)}
                onSelect={(on) => toggle(file.path, on)}
                onAction={(action) => act(file, action)}
                onDecide={() => navigate("organize", "decisions")}
              />
            ))}
          </ul>
        ) : (
          <p className="px-3 py-10 text-center text-small text-muted-foreground">{t("Ничего не нашлось")}</p>
        )}
      </div>
      <ReleaseDialog
        open={pending?.kind === "release"}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
        description={t("Выбрано: {count}. Файлы лягут по трекам и тегам этого релиза MusicBrainz.", {
          count: countLabel(pending?.paths.length ?? 0, FILES),
        })}
        pending={assign.isPending}
        onSubmit={(release) => {
          if (pending) finish(run.assign(pending.paths, release), pending.bulk)
        }}
      />
      <AlertDialog
        open={pending?.kind === "trash"}
        onOpenChange={(open) => {
          if (!open) setPending(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Отправить в корзину?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("В корзину Windows: {count}. Оттуда файлы можно восстановить.", {
                count: countLabel(pending?.paths.length ?? 0, FILES),
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Отмена")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={trash.isPending}
              onClick={(event) => {
                event.preventDefault()
                if (pending) finish(run.trash(pending.paths), pending.bulk)
              }}
            >
              {t("В корзину")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function InboxSkeleton() {
  const t = useT()
  return (
    <div aria-busy="true" aria-label={t("Загружаю входящие")} className="overflow-hidden rounded-xl border border-border">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
          <Skeleton className="size-4 rounded" />
          <Skeleton className="size-10 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}
