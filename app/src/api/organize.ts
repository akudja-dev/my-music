import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import type { Candidate } from "./downloads"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { DecisionSummary, Schema } from "./types"

export type { Candidate }
export type Group = Schema<"GroupDTO">
export type GroupFile = Schema<"FileDTO">
export type TrackRef = Schema<"TrackRefDTO">
export type InboxFile = Schema<"InboxFileDTO">
export type MoveResult = Schema<"AcceptResult">
export type Choice = components["schemas"]["ChoiceRequest"]
export type IdentifyMode = NonNullable<components["schemas"]["ReidentifyRequest"]["mode"]>

/** Детали спорной группы. Бэкенд может разбирать её заново, поэтому без повторов и надолго. */
export function useDecision(groupId: string | null) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.decision(groupId ?? ""),
    queryFn: () =>
      call(() =>
        api().GET("/api/organize/decisions/{group_id}", { params: { path: { group_id: groupId ?? "" } } }),
      ),
    enabled: ready && groupId !== null,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
}

/** Решение по группе. Группа сразу уходит из списка, не дожидаясь события decisions. */
export function useResolveDecision() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ groupId, choice }: { groupId: string; choice: Choice }) =>
      call(() =>
        api().POST("/api/organize/decisions/{group_id}/resolve", {
          params: { path: { group_id: groupId } },
          body: choice,
        }),
      ),
    onSuccess: (_result, { groupId }) => {
      client.setQueryData<DecisionSummary[]>(keys.decisions, (list) =>
        list?.filter((item) => item.group_id !== groupId),
      )
      client.removeQueries({ queryKey: keys.decision(groupId) })
    },
  })
}

export function useInbox() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.inbox,
    queryFn: () => call(() => api().GET("/api/organize/inbox")),
    enabled: ready,
  })
}

/** Действие во входящих: после него список перечитывается, событие inbox придёт следом. */
function useInboxAction<TBody, TResult>(request: (body: TBody) => Promise<TResult>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: request,
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.inbox }),
  })
}

export function useReidentify() {
  return useInboxAction((body: { paths: string[]; mode: IdentifyMode }) =>
    call(() => api().POST("/api/organize/inbox/reidentify", { body })),
  )
}

export function useAcceptAsIs() {
  return useInboxAction((paths: string[]) =>
    call(() => api().POST("/api/organize/inbox/accept", { body: { paths } })),
  )
}

export function useAssignRelease() {
  return useInboxAction((body: { paths: string[]; release: string }) =>
    call(() => api().POST("/api/organize/inbox/assign", { body })),
  )
}

export function useTrash() {
  return useInboxAction((paths: string[]) =>
    call(() => api().POST("/api/organize/inbox/trash", { body: { paths } })),
  )
}

/** Откат прогона по журналу; dryRun только считает, что вернётся. Обычная функция: тост живёт дольше экрана. */
export function undoRun(name: string, dryRun = false) {
  return call(() =>
    api().POST("/api/organize/journals/{name}/undo", { params: { path: { name } }, body: { dry_run: dryRun } }),
  )
}
