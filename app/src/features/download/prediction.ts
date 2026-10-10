import type { Candidate } from "@/api/downloads"

export type PredictionTone = "success" | "warning" | "muted"

/** Статус прогноза music-tidy: auto, ask, unsorted. */
export function predictionStatus(status: string): { label: string; tone: PredictionTone; description: string } {
  if (status === "auto") {
    return { label: "Надёжное совпадение", tone: "success", description: "Файл сразу ляжет в библиотеку" }
  }
  if (status === "ask") {
    return { label: "Спорное совпадение", tone: "warning", description: "После загрузки попросим выбрать релиз" }
  }
  return {
    label: "Не опознано",
    tone: "muted",
    description: "Файл останется во «Входящих» с аккуратным именем",
  }
}

function yearLabel(candidate: Candidate): string | null {
  if (candidate.year && candidate.original_year && candidate.original_year !== candidate.year) {
    return `${candidate.year} (оригинал ${candidate.original_year})`
  }
  return candidate.year ? String(candidate.year) : null
}

/** «Band · Album · 2001 · GB», год оригинала в скобках, если отличается. */
export function candidateLine(candidate: Candidate): string {
  return [candidate.artist, candidate.title, yearLabel(candidate), candidate.country].filter(Boolean).join(" · ")
}

/** Строка под названием релиза: «Band · 2001 · GB», название уже стоит выше. */
export function candidateMeta(candidate: Candidate): string {
  return [candidate.artist, yearLabel(candidate), candidate.country].filter(Boolean).join(" · ")
}
