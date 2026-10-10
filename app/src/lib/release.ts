import type { Candidate } from "@/api/downloads"

/** Год релиза; год оригинала в скобках, если отличается: «2011 (оригинал 1977)». */
export function releaseYear(candidate: Pick<Candidate, "year" | "original_year">): string | null {
  if (candidate.year && candidate.original_year && candidate.original_year !== candidate.year) {
    return `${candidate.year} (оригинал ${candidate.original_year})`
  }
  return candidate.year ? String(candidate.year) : null
}
