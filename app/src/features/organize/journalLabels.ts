import type { Journal, UndoCounts } from "@/api/runs"
import { t } from "@/i18n"

const SOURCES: Record<string, string> = {
  download: "Загрузка",
  decision: "Решение",
  inbox: "Входящие",
  manual: "Разбор папки",
}

export function journalSource(source: string): string {
  return SOURCES[source] ? t(SOURCES[source], undefined, "status") : t("Прогон", undefined, "status")
}

const OPERATIONS: Record<string, string> = {
  move: "Перемещён",
  tags: "Теги",
  cover_file: "Обложка в папке",
  artist_image: "Фото исполнителя",
  mkdir: "Новая папка",
  rmdir: "Удалена пустая папка",
}

export function operationLabel(op: string): string {
  return OPERATIONS[op] ? t(OPERATIONS[op], undefined, "status") : op
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

/** Счётчики прогона: перемещено, теги, обложки (встроенные и cover.jpg). */
export function journalCounts(journal: Pick<Journal, "counts">): { moved: number; tagged: number; covers: number } {
  const counts = journal.counts
  return {
    moved: count(counts.files_moved),
    tagged: count(counts.files_tagged),
    covers: count(counts.covers_embedded) + count(counts.covers_written),
  }
}

/** Что вернёт откат: итог сухого прогона для подтверждения. */
export function undoSummary(counts: UndoCounts): string {
  const base = t(
    "Вернётся файлов: {moves}, теги: {tags}, обложки: {covers}, папки: {dirs}.",
    { moves: counts.moves, tags: counts.tags, covers: counts.covers, dirs: counts.dirs },
    "status",
  )
  return counts.errors ? `${base} ${t("Не получится: {errors}.", { errors: counts.errors }, "status")}` : base
}
