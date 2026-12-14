import type { Candidate } from "@/api/downloads"
import { t } from "@/i18n"

/** Год релиза; год оригинала в скобках, если отличается: «2011 (оригинал 1977)». */
export function releaseYear(candidate: Pick<Candidate, "year" | "original_year">): string | null {
  if (candidate.year && candidate.original_year && candidate.original_year !== candidate.year) {
    return t("{year} (оригинал {original})", { year: candidate.year, original: candidate.original_year })
  }
  return candidate.year ? String(candidate.year) : null
}
