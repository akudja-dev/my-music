import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import { type Choice, type Group, undoRun } from "./organize"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { EventPayloads, Schema } from "./types"

export type Run = Schema<"RunDTO">
export type RunEvent = EventPayloads["run"]
export type RunProgress = EventPayloads["run_progress"]
export type ApplyResult = Schema<"ApplyDTO">
export type Plan = Schema<"PlanDTO">
export type TrackPlan = Schema<"TrackPlanDTO">
export type Journal = Schema<"JournalDTO">
export type JournalDetail = Schema<"JournalDetailDTO">
export type JournalEntry = Schema<"JournalEntryDTO">
export type UndoCounts = Schema<"UndoResult">
export type RunSettings = components["schemas"]["RunRequest"]
export type RunMode = NonNullable<RunSettings["mode"]>

/** Событие run несёт разбор без групп: группы из кэша сохраняются. Без кэша событие ждёт запроса. */
export function mergeRun(cached: Run | undefined, event: RunEvent): Run | undefined {
  return cached ? { ...event, groups: cached.groups } : undefined
}

/** Новая группа встаёт в конец, изменённая остаётся на своём месте. */
export function upsertGroup(run: Run | undefined, group: Group): Run | undefined {
  if (!run) return run
  const index = run.groups.findIndex((item) => item.group_id === group.group_id)
  const groups =
    index === -1 ? [...run.groups, group] : run.groups.map((item, position) => (position === index ? group : item))
  return { ...run, groups }
}

export function patchProgress(run: Run | undefined, event: RunProgress): Run | undefined {
  return run ? { ...run, stage: event.stage, current: event.current, total: event.total } : run
}

/** Применённые группы помечаются сразу, не дожидаясь перечитывания разбора. */
export function markApplied(run: Run | undefined, applied: string[]): Run | undefined {
  if (!run || !applied.length) return run
  const done = new Set(applied)
  return {
    ...run,
    groups: run.groups.map((group) => (done.has(group.group_id) ? { ...group, applied: true } : group)),
  }
}

/** Разборы в памяти бэкенда, новые первыми: так интерфейс подхватывает идущий разбор. */
export function useRuns() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.runs,
    queryFn: () => call(() => api().GET("/api/organize/runs")),
    enabled: ready,
  })
}

/** Разбор целиком, с группами; дальше его держат свежим события run, run_group и run_progress. */
export function useRun(runId: string | null) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.run(runId ?? ""),
    queryFn: () =>
      call(() => api().GET("/api/organize/runs/{run_id}", { params: { path: { run_id: runId ?? "" } } })),
    enabled: ready && runId !== null,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })
}

export function useStartRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: RunSettings) => call(() => api().POST("/api/organize/runs", { body })),
    onSuccess: (run) => {
      client.setQueryData(keys.run(run.id), run)
      void client.invalidateQueries({ queryKey: keys.runs })
    },
  })
}

export function useCancelRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (runId: string) =>
      call(() => api().POST("/api/organize/runs/{run_id}/cancel", { params: { path: { run_id: runId } } })),
    onSuccess: (run) => client.setQueryData<Run>(keys.run(run.id), (cached) => mergeRun(cached, run)),
  })
}

export function useDisposeRun() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (runId: string) =>
      call(() => api().DELETE("/api/organize/runs/{run_id}", { params: { path: { run_id: runId } } })),
    onSuccess: (_result, runId) => {
      client.removeQueries({ queryKey: keys.run(runId) })
      void client.invalidateQueries({ queryKey: keys.runs })
    },
  })
}

/** Выбор по спорной группе разбора: группа с планом сразу встаёт в кэш. */
export function useResolveInRun(runId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ groupId, choice }: { groupId: string; choice: Choice }) =>
      call(() =>
        api().POST("/api/organize/runs/{run_id}/resolve", {
          params: { path: { run_id: runId } },
          body: { ...choice, group_id: groupId },
        }),
      ),
    onSuccess: (group) => client.setQueryData<Run>(keys.run(runId), (cached) => upsertGroup(cached, group)),
  })
}

export function useApplyRun(runId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (groupIds: string[]) =>
      call(() =>
        api().POST("/api/organize/runs/{run_id}/apply", {
          params: { path: { run_id: runId } },
          body: { group_ids: groupIds },
        }),
      ),
    onSuccess: (result) => client.setQueryData<Run>(keys.run(runId), (cached) => markApplied(cached, result.applied)),
  })
}

export function useJournals() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.journals,
    queryFn: () => call(() => api().GET("/api/organize/journals")),
    enabled: ready,
  })
}

export function useJournal(name: string | null) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.journal(name ?? ""),
    queryFn: () => call(() => api().GET("/api/organize/journals/{name}", { params: { path: { name: name ?? "" } } })),
    enabled: ready && name !== null,
    retry: false,
  })
}

/** Откат прогона: сухой прогон только считает, настоящий обновляет журнал. */
export function useUndoJournal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ name, dryRun }: { name: string; dryRun: boolean }) => undoRun(name, dryRun),
    onSuccess: (_counts, { name, dryRun }) => {
      if (dryRun) return
      void client.invalidateQueries({ queryKey: keys.journals })
      void client.invalidateQueries({ queryKey: keys.journal(name) })
    },
  })
}
