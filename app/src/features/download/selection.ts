import type { Entry } from "@/api/downloads"

/** По умолчанию отмечено всё доступное, кроме уже скачанного. */
export function defaultSelection(entries: readonly Entry[]): Set<string> {
  return new Set(entries.filter((entry) => entry.available && !entry.already_downloaded).map((entry) => entry.id))
}

export function selectable(entries: readonly Entry[]): Entry[] {
  return entries.filter((entry) => entry.available)
}

/** Поиск по названию, тегам и загрузившему, без учёта регистра. */
export function filterEntries(entries: readonly Entry[], query: string): Entry[] {
  const needle = query.trim().toLocaleLowerCase("ru")
  if (!needle) return [...entries]
  return entries.filter((entry) =>
    [entry.title, entry.tags.title, entry.tags.artist, entry.uploader].some((value) =>
      value?.toLocaleLowerCase("ru").includes(needle),
    ),
  )
}

/** Отметить или снять видимые доступные треки; скрытые фильтром не меняются. */
export function setVisible(selection: ReadonlySet<string>, visible: readonly Entry[], checked: boolean): Set<string> {
  const next = new Set(selection)
  for (const entry of visible) {
    if (!entry.available) continue
    if (checked) next.add(entry.id)
    else next.delete(entry.id)
  }
  return next
}

export function toggleEntry(selection: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selection)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
}

export function totalDuration(entries: readonly Entry[]): number {
  return entries.reduce((sum, entry) => sum + (entry.duration ?? 0), 0)
}
