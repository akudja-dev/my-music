import type { Candidate } from "@/api/downloads"
import { t } from "@/i18n"
import { releaseYear } from "@/lib/release"

export type PredictionTone = "success" | "warning" | "muted"

/** Статус прогноза music-tidy: auto, ask, unsorted. */
export function predictionStatus(status: string): { label: string; tone: PredictionTone; description: string } {
  if (status === "auto") {
    return {
      label: t("Надёжное совпадение"),
      tone: "success",
      description: t("Файл сразу ляжет в библиотеку"),
    }
  }
  if (status === "ask") {
    return {
      label: t("Спорное совпадение"),
      tone: "warning",
      description: t("После загрузки попросим выбрать релиз"),
    }
  }
  return {
    label: t("Не опознано"),
    tone: "muted",
    description: t("Файл останется во «Входящих» с аккуратным именем"),
  }
}

/** «Band · Album · 2001 · GB», год оригинала в скобках, если отличается. */
export function candidateLine(candidate: Candidate): string {
  return [candidate.artist, candidate.title, releaseYear(candidate), candidate.country].filter(Boolean).join(" · ")
}

/** Строка под названием релиза: «Band · 2001 · GB», название уже стоит выше. */
export function candidateMeta(candidate: Candidate): string {
  return [candidate.artist, releaseYear(candidate), candidate.country].filter(Boolean).join(" · ")
}
