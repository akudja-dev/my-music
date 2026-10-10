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

/** «Band · Album · 2001 · GB», год оригинала в скобках, если отличается. */
export function candidateLine(candidate: Candidate): string {
  const year =
    candidate.year && candidate.original_year && candidate.original_year !== candidate.year
      ? `${candidate.year} (оригинал ${candidate.original_year})`
      : candidate.year
        ? String(candidate.year)
        : null
  return [candidate.artist, candidate.title, year, candidate.country].filter(Boolean).join(" · ")
}
