import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { Schema } from "./types"

export type CollectionStatus = Schema<"CollectionStatus">
export type Duplicate = Schema<"DuplicateDTO">
export type CollectionCheckBody = components["schemas"]["CollectionCheckRequest"]

/** Состояние индекса медиатеки; событие collection держит его свежим. */
export function useCollectionStatus(enabled = true) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.collection,
    queryFn: () => call(() => api().GET("/api/collection")),
    enabled: ready && enabled,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useRescanCollection() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => call(() => api().POST("/api/collection/rescan")),
    onSuccess: (status) => client.setQueryData(keys.collection, status),
  })
}

export function collectionCheckQuery(body: CollectionCheckBody | null, enabled: boolean) {
  return queryOptions({
    queryKey: keys.collectionCheck(body),
    queryFn: () => call(() => api().POST("/api/collection/check", { body: body as CollectionCheckBody })),
    enabled: enabled && body !== null,
    staleTime: 60_000,
    retry: false,
  })
}

/** Какие треки превью уже лежат в медиатеке; body null, пока медиатека не задана. */
export function useCollectionCheck(body: CollectionCheckBody | null) {
  const ready = useBackendReady()
  return useQuery(collectionCheckQuery(body, ready))
}
