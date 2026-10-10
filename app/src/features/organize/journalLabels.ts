import type { Journal, UndoCounts } from "@/api/runs"

const SOURCES: Record<string, string> = {
  download: "Загрузка",
  decision: "Решение",
  inbox: "Входящие",
  manual: "Разбор папки",
}

export function journalSource(source: string): string {
  return SOURCES[source] ?? "Прогон"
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
  return OPERATIONS[op] ?? op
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
  const base = `Вернётся файлов: ${counts.moves}, теги: ${counts.tags}, обложки: ${counts.covers}, папки: ${counts.dirs}.`
  return counts.errors ? `${base} Не получится: ${counts.errors}.` : base
}
