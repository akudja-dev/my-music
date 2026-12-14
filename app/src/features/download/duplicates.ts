import { useMemo, useState } from "react"
import { type CollectionCheckBody, type Duplicate, useCollectionCheck } from "@/api/collection"
import { useSettings } from "@/api/queries"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { t } from "@/i18n"

const NONE: ReadonlyMap<string, Duplicate> = new Map()

/** Подпись дубля: тот же альбом или тот же трек в другом альбоме, сингле. */
export function duplicateLabel(duplicate: Duplicate): string {
  return duplicate.same_album ? t("Уже есть") : t("Похоже, есть")
}

export function duplicateHint(duplicate: Duplicate): string {
  return t("В медиатеке: {path}", { path: duplicate.path })
}

export function withoutIds(selection: ReadonlySet<string>, ids: readonly string[]): Set<string> {
  const next = new Set(selection)
  for (const id of ids) next.delete(id)
  return next
}

/**
 * Треки превью, которые уже есть в медиатеке. Каждый найденный дубль один раз
 * передаётся в onFound, чтобы снять его с выбора; вернуть галочку можно.
 * Без медиатеки в настройках сверки нет.
 */
export function useDuplicates(
  body: CollectionCheckBody,
  onFound?: (ids: string[]) => void,
): ReadonlyMap<string, Duplicate> {
  const enabled = Boolean(useSettings().data?.library.collection)
  const key = useDebouncedValue(enabled ? JSON.stringify(body) : "", 500)
  const check = useCollectionCheck(key ? (JSON.parse(key) as CollectionCheckBody) : null)
  const found = enabled && check.data ? check.data.duplicates : null
  const duplicates = useMemo(
    () => (found?.length ? new Map(found.map((duplicate) => [duplicate.entry_id, duplicate])) : NONE),
    [found],
  )
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set())
  // Новые дубли снимаются с выбора прямо в рендере: без лишнего кадра с отмеченным дублем.
  const fresh = found?.map((duplicate) => duplicate.entry_id).filter((id) => !seen.has(id)) ?? []
  if (fresh.length) {
    setSeen(new Set([...seen, ...fresh]))
    onFound?.(fresh)
  }
  return duplicates
}
