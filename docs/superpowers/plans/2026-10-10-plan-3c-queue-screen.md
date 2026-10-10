# План 3c: экран «Очередь»

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Экран «Очередь» показывает задания загрузки карточками (обложка, название, статус иконкой и текстом, прогресс, скорость, оставшееся время, действия: пауза, продолжить, отменить, повторить, убрать, показать в проводнике, перейти к решению), раскрывает плейлист до треков с их состоянием и ошибками, отдельной вкладкой даёт историю скачанного с поиском и подгрузкой; когда задание закончилось, а окно не в фокусе, приходит уведомление Windows.

**Architecture:** `api/jobs.ts` (react-query: список заданий, команды, удаление, очистка завершённых, история постранично). Вся логика статусов в чистых функциях `features/queue/status.ts` (статус задания и трека, доступные действия, скорость и время, переход в итог для уведомления), экраны собраны из `JobCard`, `JobItems`, `ActiveJobs`, `HistoryList`, `QueuePage`. Уведомления о завершении считает `useEventSync` по событиям `job`, сравнивая прежний итог задания с новым.

**Tech Stack:** React 19, TypeScript 6, @tanstack/react-query 5 (`useInfiniteQuery`), zustand, shadcn/ui (Tabs, Collapsible, Tooltip, Badge, Button, Skeleton), lucide-react, sonner, Vitest 5 + Testing Library.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, раздел 3 («Очередь») и раздел 5 (экран «Очередь», статус иконкой и текстом, уведомления, пустые состояния, скелетоны).

**Окружение:** планы 3a и 3b выполнены (оболочка, слой API, загрузка, плеер). Команды из `app\`: `pnpm test`, `pnpm build`, `pnpm lint`.

## Global Constraints

- Состояния задания: `queued`, `running`, `paused`, `done`, `partial`, `failed`, `canceled`; состояния организации: `pending`, `running`, `done`, `needs_decision`, `in_inbox`, `failed`. Пользователь видит: «В очереди», «Загрузка», «Обработка», «Организация», «Готово», «Требует решения», «Во входящих», «Ошибка», «Отменено», «Пауза».
- Карточка задания: обложка 56 px, название, подзаголовок, статус, тонкая полоса прогресса (через `transform`), скорость и оставшееся время, действия. Плейлист раскрывается до треков.
- Действия: пауза (с сохранением `.part`), продолжить, отменить, повторить, «показать в проводнике», «перейти к решению», убрать завершённое из списка, «Очистить завершённые».
- Уведомление Windows, когда задание готово, если окно не в фокусе; про «нужно решение» уведомляет событие `notice` бэкенда (план 3a), здесь не дублируется.
- «История»: всё скачанное с источником и итоговым путём, поиск, подгрузка по 50.
- Статус всегда иконкой и текстом; иконочные кнопки с `aria-label` и подсказкой; скелетоны для загрузки дольше 300 мс; пустые состояния с действием.
- Тексты по-русски, без длинного тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Приложение открыли, когда в очереди уже есть давно завершённые задания: уведомления о них не сыплются, приходит только о тех, что завершились при открытом окне. Тест: `jobMilestone` без прежнего состояния (Task 1).
2. Плейлист на 40 треков, три упали с разными ошибками: карточка показывает «Готово частично: 37 из 40», в раскрытом списке у каждого упавшего трека своя ошибка, «Повторить» перезапускает только упавшие. Тесты: `jobStatus` (Task 1), `JobCard` (Task 2).
3. Пользователь жмёт «Убрать» у задания, которое ещё качает: кнопки нет, а если бэкенд ответит 409, показывается его текст. Тест: `jobActions` (Task 1).
4. Включена автоорганизация: задание сначала «done/pending», потом «done/done»; уведомление приходит один раз, когда файл уже в библиотеке. Тест: `jobMilestone` (Task 1).
5. История на тысячи файлов: первая страница 50 строк, «Показать ещё» добирает следующие, поиск сбрасывает подгрузку. Тест: `HistoryList` (Task 3).

---

### Task 1: Задания: данные, статусы, уведомления о готовности

**Files:**
- Create: `app/src/api/jobs.ts`, `app/src/features/queue/status.ts`
- Modify: `app/src/components/common/StatusBadge.tsx` (целиком, проп `spin`), `app/src/app/useEventSync.ts` (целиком)
- Test: `app/src/features/queue/status.test.ts`, `app/src/app/useEventSync.test.tsx` (целиком)

**Interfaces:**
- Consumes: `api`, `call` (`@/api/client`); `keys`, `useBackendReady` (`@/api/queries`); `upsertJob`, `removeJob`, `ACTIVE_JOB_STATES` (`@/api/cache`); `Job`, `JobItem` (`@/api/types`); `StatusTone` (`@/components/common/StatusBadge`); `notifyInBackground` (`@/lib/platform`); фикстуры `makeJob`, `makeItem`; `FakeSocket`, `createTestClient`.
- Produces:
  - `api/jobs.ts`: `type JobCommand = "pause" | "resume" | "cancel" | "retry"`, `HISTORY_PAGE = 50`, `useJobs()`, `useJobCommand()` (`mutate({ id, command })`), `useRemoveJob()` (`mutate(id)`), `useClearFinished()`, `useHistory(query)` (`useInfiniteQuery`, страницы по 50).
  - `features/queue/status.ts`: `interface StatusView { label; tone; icon; spin? }`, `jobStatus(job)`, `itemStatus(item)`, `type JobAction = "pause" | "resume" | "cancel" | "retry" | "decide" | "reveal" | "remove"`, `jobActions(job)`, `revealTarget(job) -> string | null`, `transferStats(job) -> { speed, eta }`, `milestoneKey(job)`, `jobMilestone(previousKey | undefined, job) -> { title, body } | null`.
  - `StatusBadge({ tone, icon, children, spin?, className? })`.
  - `useEventSync`: при переходе задания в итог (готово, частично, во входящих, ошибка организации, ошибка загрузки) вызывает `notifyInBackground(title, body)`; первое увиденное состояние задания уведомления не даёт.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/queue/status.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeItem, makeJob } from "@/test/fixtures"
import { itemStatus, jobActions, jobMilestone, jobStatus, milestoneKey, revealTarget, transferStats } from "./status"

const playlist = (overrides: Parameters<typeof makeJob>[0] = {}) => {
  const items = overrides.items ?? [
    makeItem({ id: "a", state: "done", progress: 1 }),
    makeItem({ id: "b", state: "downloading", progress: 0.5, speed: 1000, eta: 30 }),
    makeItem({ id: "c", state: "downloading", progress: 0.2, speed: 500, eta: 90 }),
  ]
  const done = items.filter((item) => item.state === "done").length
  return makeJob({
    kind: "playlist",
    mode: "album",
    items,
    counts: { total: items.length, done, failed: 0, active: 0, queued: 0 },
    ...overrides,
  })
}

describe("jobStatus", () => {
  it("очередь, пауза, отмена, ошибка", () => {
    expect(jobStatus(makeJob({ state: "queued" })).label).toBe("В очереди")
    expect(jobStatus(makeJob({ state: "paused" })).label).toBe("Пауза")
    expect(jobStatus(makeJob({ state: "canceled" })).label).toBe("Отменено")
    expect(jobStatus(makeJob({ state: "failed" }))).toMatchObject({ label: "Ошибка", tone: "destructive" })
  })

  it("загрузка плейлиста со счётчиком, обработка", () => {
    expect(jobStatus(playlist({ state: "running" })).label).toBe("Загрузка: 1 из 3")
    const processing = makeJob({ state: "running", items: [makeItem({ state: "processing" })] })
    expect(jobStatus(processing)).toMatchObject({ label: "Обработка", spin: true })
  })

  it("после загрузки показывает организацию и её итог", () => {
    expect(jobStatus(makeJob({ state: "done", organize_state: "running" })).label).toBe("Организация")
    expect(jobStatus(makeJob({ state: "done", organize_state: "needs_decision" }))).toMatchObject({
      label: "Требует решения",
      tone: "warning",
    })
    expect(jobStatus(makeJob({ state: "done", organize_state: "in_inbox" })).label).toBe("Во входящих")
    expect(jobStatus(makeJob({ state: "done", organize_state: "failed" })).label).toBe("Ошибка организации")
    expect(jobStatus(makeJob({ state: "done", organize_state: "done" }))).toMatchObject({ label: "Готово", tone: "success" })
  })

  it("без автоорганизации готовое лежит во входящих", () => {
    expect(jobStatus(makeJob({ state: "done", organize_state: null })).label).toBe("Во входящих")
  })

  it("частичный итог со счётчиком", () => {
    const job = playlist({
      state: "partial",
      organize_state: "done",
      items: [makeItem({ id: "a", state: "done" }), makeItem({ id: "b", state: "failed" })],
    })
    expect(jobStatus(job)).toMatchObject({ label: "Готово частично: 1 из 2", tone: "warning" })
  })
})

describe("itemStatus", () => {
  it("трек в библиотеке, с заметкой организации, в работе", () => {
    expect(itemStatus(makeItem({ state: "done", final_path: "C:\\Music\\a.opus" })).label).toBe("В библиотеке")
    expect(itemStatus(makeItem({ state: "done", organize_note: "требует решения" })).label).toBe("Требует решения")
    expect(itemStatus(makeItem({ state: "processing", stage: "Обложка" })).label).toBe("Обложка")
    expect(itemStatus(makeItem({ state: "failed" })).tone).toBe("destructive")
  })
})

describe("jobActions и revealTarget", () => {
  it("идущее задание можно поставить на паузу или отменить, но не убрать", () => {
    expect(jobActions(makeJob({ state: "running" }))).toEqual(["pause", "cancel"])
    expect(jobActions(makeJob({ state: "paused" }))).toEqual(["resume", "cancel"])
  })

  it("частичный итог: решение, проводник, повтор, убрать", () => {
    const job = makeJob({
      state: "partial",
      organize_state: "needs_decision",
      items: [makeItem({ id: "a", state: "done", file_path: "C:\\Music\\_inbox\\a.opus" }), makeItem({ id: "b", state: "failed" })],
    })
    expect(jobActions(job)).toEqual(["decide", "reveal", "retry", "remove"])
    expect(revealTarget(job)).toBe("C:\\Music\\_inbox\\a.opus")
  })

  it("итоговый путь важнее пути во входящих", () => {
    const job = makeJob({
      state: "done",
      items: [makeItem({ state: "done", file_path: "C:\\in\\a.opus", final_path: "C:\\lib\\a.opus" })],
    })
    expect(revealTarget(job)).toBe("C:\\lib\\a.opus")
    expect(jobActions(job)).toEqual(["reveal", "remove"])
  })
})

describe("transferStats", () => {
  it("скорость суммируется, оставшееся время по самому долгому", () => {
    expect(transferStats(playlist({ state: "running" }))).toEqual({ speed: 1500, eta: 90 })
    expect(transferStats(makeJob({ state: "queued" }))).toEqual({ speed: null, eta: null })
  })
})

describe("jobMilestone", () => {
  const running = milestoneKey(makeJob({ state: "running" }))

  it("первое увиденное состояние уведомления не даёт", () => {
    expect(jobMilestone(undefined, makeJob({ state: "done", organize_state: "done" }))).toBeNull()
  })

  it("ждёт конца организации и уведомляет один раз", () => {
    const pending = makeJob({ state: "done", organize_state: "pending" })
    expect(jobMilestone(running, pending)).toBeNull()
    const done = makeJob({ state: "done", organize_state: "done" })
    expect(jobMilestone(milestoneKey(pending), done)).toEqual({ title: "Загрузка готова", body: "«Song» в библиотеке" })
    expect(jobMilestone(milestoneKey(done), done)).toBeNull()
  })

  it("решение уведомляет бэкенд, здесь молчим", () => {
    expect(jobMilestone(running, makeJob({ state: "done", organize_state: "needs_decision" }))).toBeNull()
  })

  it("входящие, частичный итог и ошибка", () => {
    expect(jobMilestone(running, makeJob({ state: "done", organize_state: null }))?.body).toBe("«Song» во «Входящих»")
    expect(jobMilestone(running, makeJob({ state: "partial", organize_state: "done" }))?.body).toBe(
      "«Song»: скачано не всё",
    )
    expect(jobMilestone(running, makeJob({ state: "failed" }))).toEqual({ title: "Загрузка не удалась", body: "Song" })
  })
})
```

**File:** `app/src/app/useEventSync.test.tsx`

```tsx
import { QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { EventSocket } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { notifyInBackground } from "@/lib/platform"
import { makeItem, makeJob } from "@/test/fixtures"
import { FakeSocket } from "@/test/fake-socket"
import { createTestClient } from "@/test/render"
import { useEventSync } from "./useEventSync"

vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform")>()),
  notifyInBackground: vi.fn(async () => undefined),
}))

function setup() {
  const client = createTestClient()
  const socket = new EventSocket((url) => new FakeSocket(url), [100])
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  renderHook(() => useEventSync(socket), { wrapper })
  socket.connect({ url: "http://127.0.0.1:1", token: "t" })
  const server = FakeSocket.all[FakeSocket.all.length - 1]
  server.open()
  return { client, server }
}

beforeEach(() => {
  FakeSocket.all = []
})

describe("useEventSync", () => {
  it("прогресс и смена состояния задания попадают в кэш", () => {
    const { client, server } = setup()
    client.setQueryData(keys.activeJobs, [makeJob({ state: "running", items: [makeItem({ state: "downloading" })] })])
    server.send({
      type: "job_progress",
      data: {
        id: "i1",
        job_id: "j1",
        state: "downloading",
        progress: 0.5,
        downloaded_bytes: 5,
        total_bytes: 10,
        speed: 1,
        eta: 5,
      },
      ts: 1,
    })
    expect(client.getQueryData<Job[]>(keys.activeJobs)?.[0].progress).toBe(0.5)
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 2 })
    expect(client.getQueryData<Job[]>(keys.activeJobs)).toEqual([])
  })

  it("событие без загруженного списка не создаёт кэш", () => {
    const { client, server } = setup()
    server.send({ type: "job", data: makeJob({ id: "new", state: "queued" }), ts: 1 })
    expect(client.getQueryData(keys.activeJobs)).toBeUndefined()
  })

  it("завершённое задание перечитывает историю", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
  })

  it("решения перечитываются по событию", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "decisions", data: { count: 2 }, ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.decisions })
  })

  it("итог задания даёт уведомление Windows один раз", () => {
    const { client, server } = setup()
    client.setQueryData(keys.jobs, [makeJob({ state: "running" })])
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "pending" }), ts: 1 })
    expect(notifyInBackground).not.toHaveBeenCalled()
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 2 })
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 3 })
    expect(notifyInBackground).toHaveBeenCalledTimes(1)
    expect(notifyInBackground).toHaveBeenCalledWith("Загрузка готова", "«Song» в библиотеке")
  })

  it("о задании, которое уже было готово до открытия, уведомления нет", () => {
    const { server } = setup()
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 1 })
    expect(notifyInBackground).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находится `./status` в `features/queue`; в `useEventSync` нет уведомлений (`notifyInBackground` не вызывается).

- [ ] **Step 3: Данные заданий**

**File:** `app/src/api/jobs.ts`

```ts
import { type QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { removeJob, upsertJob } from "./cache"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { Job } from "./types"

export type JobCommand = "pause" | "resume" | "cancel" | "retry"

export const HISTORY_PAGE = 50

/** Все задания очереди: идущие и завершённые, пока их не очистили. */
export function useJobs() {
  const ready = useBackendReady()
  return useQuery({ queryKey: keys.jobs, queryFn: () => call(() => api().GET("/api/jobs")), enabled: ready })
}

function storeJob(client: QueryClient, job: Job): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
}

export function useJobCommand() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, command }: { id: string; command: JobCommand }) =>
      call(() => api().POST("/api/jobs/{job_id}/{action}", { params: { path: { job_id: id, action: command } } })),
    onSuccess: (job) => storeJob(client, job),
  })
}

export function useRemoveJob() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => call(() => api().DELETE("/api/jobs/{job_id}", { params: { path: { job_id: id } } })),
    onSuccess: (_result, id) => {
      client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
      client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
    },
  })
}

export function useClearFinished() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => call(() => api().POST("/api/jobs/clear-finished")),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["jobs"] }),
  })
}

/** История скачанного: поиск и подгрузка страницами по HISTORY_PAGE. */
export function useHistory(query: string) {
  const ready = useBackendReady()
  return useInfiniteQuery({
    queryKey: [...keys.history, "list", query] as const,
    queryFn: ({ pageParam }) =>
      call(() =>
        api().GET("/api/history", { params: { query: { q: query, limit: HISTORY_PAGE, offset: pageParam } } }),
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.length === HISTORY_PAGE ? pages.length * HISTORY_PAGE : undefined),
    enabled: ready,
  })
}
```

**File:** `app/src/components/common/StatusBadge.tsx`

```tsx
import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type StatusTone = "success" | "warning" | "destructive" | "info" | "muted" | "primary"

const TONES: Record<StatusTone, string> = {
  success: "bg-success/12 text-success",
  warning: "bg-warning/14 text-warning",
  destructive: "bg-destructive/12 text-destructive",
  info: "bg-info/12 text-info",
  muted: "bg-muted text-muted-foreground",
  primary: "bg-primary/12 text-primary",
}

interface StatusBadgeProps {
  tone: StatusTone
  icon: LucideIcon
  children: ReactNode
  /** Идёт работа: иконка вращается (без вращения при reduced motion). */
  spin?: boolean
  className?: string
}

/** Статус иконкой и текстом, не только цветом. */
export function StatusBadge({ tone, icon: Icon, children, spin = false, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium",
        TONES[tone],
        className,
      )}
    >
      <Icon
        className={cn("size-3.5", spin && "animate-spin motion-reduce:animate-none")}
        strokeWidth={2}
        aria-hidden="true"
      />
      {children}
    </span>
  )
}
```

- [ ] **Step 4: Статусы, действия, итог для уведомления**

**File:** `app/src/features/queue/status.ts`

```ts
import {
  ArrowDownToLine,
  Ban,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Clock,
  Inbox,
  LoaderCircle,
  type LucideIcon,
  OctagonAlert,
  Pause,
  Sparkles,
} from "lucide-react"
import { ACTIVE_JOB_STATES } from "@/api/cache"
import type { Job, JobItem } from "@/api/types"
import type { StatusTone } from "@/components/common/StatusBadge"

export interface StatusView {
  label: string
  tone: StatusTone
  icon: LucideIcon
  /** Идёт работа: иконка вращается. */
  spin?: boolean
}

/** Что показать у задания: загрузка, затем организация и её итог. */
export function jobStatus(job: Job): StatusView {
  const progress = job.kind === "playlist" ? `: ${job.counts.done} из ${job.counts.total}` : ""
  switch (job.state) {
    case "queued":
      return { label: "В очереди", tone: "muted", icon: Clock }
    case "paused":
      return { label: "Пауза", tone: "muted", icon: Pause }
    case "canceled":
      return { label: "Отменено", tone: "muted", icon: Ban }
    case "failed":
      return { label: "Ошибка", tone: "destructive", icon: OctagonAlert }
    case "running": {
      const downloading = job.items.some((item) => item.state === "downloading")
      const processing = job.items.some((item) => item.state === "processing")
      return processing && !downloading
        ? { label: `Обработка${progress}`, tone: "primary", icon: LoaderCircle, spin: true }
        : { label: `Загрузка${progress}`, tone: "primary", icon: ArrowDownToLine }
    }
    case "done":
    case "partial":
      return finishedStatus(job)
  }
}

function finishedStatus(job: Job): StatusView {
  const partial = job.state === "partial"
  switch (job.organize_state) {
    case "pending":
    case "running":
      return { label: "Организация", tone: "info", icon: Sparkles }
    case "needs_decision":
      return { label: "Требует решения", tone: "warning", icon: CircleHelp }
    case "in_inbox":
      return { label: "Во входящих", tone: "info", icon: Inbox }
    case "failed":
      return { label: "Ошибка организации", tone: "destructive", icon: CircleAlert }
    default:
      if (partial) {
        return {
          label: `Готово частично: ${job.counts.done} из ${job.counts.total}`,
          tone: "warning",
          icon: CircleAlert,
        }
      }
      return job.organize_state === "done"
        ? { label: "Готово", tone: "success", icon: CircleCheck }
        : { label: "Во входящих", tone: "info", icon: Inbox }
  }
}

function capitalize(text: string): string {
  return text ? text.charAt(0).toLocaleUpperCase("ru") + text.slice(1) : text
}

/** Состояние трека внутри задания. */
export function itemStatus(item: JobItem): StatusView {
  switch (item.state) {
    case "queued":
      return { label: "В очереди", tone: "muted", icon: Clock }
    case "paused":
      return { label: "Пауза", tone: "muted", icon: Pause }
    case "canceled":
      return { label: "Отменено", tone: "muted", icon: Ban }
    case "failed":
      return { label: "Ошибка", tone: "destructive", icon: OctagonAlert }
    case "downloading":
      return { label: "Загрузка", tone: "primary", icon: ArrowDownToLine }
    case "processing":
      return { label: item.stage ?? "Обработка", tone: "primary", icon: LoaderCircle, spin: true }
    case "done":
      if (item.final_path) return { label: "В библиотеке", tone: "success", icon: CircleCheck }
      if (item.organize_note) return { label: capitalize(item.organize_note), tone: "info", icon: Inbox }
      return { label: "Скачано", tone: "success", icon: CircleCheck }
  }
}

export type JobAction = "pause" | "resume" | "cancel" | "retry" | "decide" | "reveal" | "remove"

/** Файл для «Показать в проводнике»: итоговый путь, иначе путь во входящих. */
export function revealTarget(job: Job): string | null {
  for (const item of job.items) {
    const path = item.final_path ?? (item.state === "done" ? item.file_path : null)
    if (path) return path
  }
  return null
}

/** Доступные действия по порядку показа. Идущее задание убрать нельзя: бэкенд ответит 409. */
export function jobActions(job: Job): JobAction[] {
  const actions: JobAction[] = []
  if (job.state === "queued" || job.state === "running") actions.push("pause", "cancel")
  if (job.state === "paused") actions.push("resume", "cancel")
  if (job.organize_state === "needs_decision") actions.push("decide")
  if (revealTarget(job)) actions.push("reveal")
  if (job.state === "failed" || job.state === "partial" || job.state === "canceled") actions.push("retry")
  if (!ACTIVE_JOB_STATES.has(job.state)) actions.push("remove")
  return actions
}

/** Скорость всех идущих треков и время до конца самого долгого. */
export function transferStats(job: Job): { speed: number | null; eta: number | null } {
  let speed = 0
  let eta = 0
  for (const item of job.items) {
    if (item.state !== "downloading") continue
    speed += item.speed ?? 0
    eta = Math.max(eta, item.eta ?? 0)
  }
  return { speed: speed || null, eta: eta || null }
}

export function milestoneKey(job: Pick<Job, "state" | "organize_state">): string {
  return `${job.state}:${job.organize_state ?? ""}`
}

/**
 * Итог задания для уведомления Windows: только переход из другого известного
 * состояния. Первое увиденное состояние молчит, чтобы старые задания не
 * уведомляли при открытии. «Нужно решение» уведомляет бэкенд событием notice.
 */
export function jobMilestone(previousKey: string | undefined, job: Job): { title: string; body: string } | null {
  if (previousKey === undefined || previousKey === milestoneKey(job)) return null
  if (job.state === "failed") return { title: "Загрузка не удалась", body: job.title }
  if (job.state !== "done" && job.state !== "partial") return null
  switch (job.organize_state) {
    case "pending":
    case "running":
    case "needs_decision":
      return null
    case "failed":
      return { title: "Загрузка готова", body: `«${job.title}»: организация не удалась` }
    case "in_inbox":
    case null:
      return { title: "Загрузка готова", body: `«${job.title}» во «Входящих»` }
    default:
      return {
        title: "Загрузка готова",
        body: job.state === "partial" ? `«${job.title}»: скачано не всё` : `«${job.title}» в библиотеке`,
      }
  }
}
```

**File:** `app/src/app/useEventSync.ts`

```ts
import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { type ItemPatch, patchJobItem, removeJob, upsertJob } from "@/api/cache"
import { type EventSocket, events } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { jobMilestone, milestoneKey } from "@/features/queue/status"
import { notifyInBackground } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { showNotice } from "./notices"

function patchLists(client: QueryClient, patch: ItemPatch): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => patchJobItem(list, patch))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => patchJobItem(list, patch))
}

function cachedMilestone(client: QueryClient, id: string): string | undefined {
  const cached =
    client.getQueryData<Job[]>(keys.jobs)?.find((job) => job.id === id) ??
    client.getQueryData<Job[]>(keys.activeJobs)?.find((job) => job.id === id)
  return cached ? milestoneKey(cached) : undefined
}

/**
 * События бэкенда обновляют кэш запросов: списки не перечитываются целиком.
 * Итог задания при окне в фоне даёт уведомление Windows.
 */
export function useEventSync(socket: EventSocket = events): void {
  const client = useQueryClient()
  useEffect(() => {
    const seen = new Map<string, string>()
    const stops = [
      socket.on("settings", (settings) => client.setQueryData(keys.settings, settings)),
      socket.on("job", (job) => {
        const milestone = jobMilestone(seen.get(job.id) ?? cachedMilestone(client, job.id), job)
        seen.set(job.id, milestoneKey(job))
        client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
        if (job.state === "done" || job.state === "partial") void client.invalidateQueries({ queryKey: keys.history })
        if (milestone) void notifyInBackground(milestone.title, milestone.body)
      }),
      socket.on("job_item", (item) => patchLists(client, item)),
      socket.on("job_progress", (progress) => patchLists(client, progress)),
      socket.on("job_removed", ({ id }) => {
        client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
      }),
      socket.on("decisions", () => void client.invalidateQueries({ queryKey: keys.decisions })),
      socket.on("notice", (notice) => showNotice(notice, useNavigation.getState().navigate)),
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [client, socket])
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.

Run: `pnpm build`
Expected: без ошибок типов.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add job data hooks, queue status logic and completion notifications" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Карточки заданий и активная очередь

**Files:**
- Create: `app/src/components/common/IconAction.tsx`, `app/src/features/queue/ItemError.tsx`, `app/src/features/queue/JobItems.tsx`, `app/src/features/queue/JobCard.tsx`, `app/src/features/queue/ActiveJobs.tsx`
- Test: `app/src/features/queue/JobCard.test.tsx`, `app/src/features/queue/ActiveJobs.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`useJobs`, `useJobCommand`, `useRemoveJob`, `useClearFinished`, `jobStatus`, `itemStatus`, `jobActions`, `revealTarget`, `transferStats`, `StatusBadge` с `spin`); план 3b (`CoverArt`, `errorActions`, `mockApi`); план 3a (`ProgressBar`, `EmptyState`, `isActiveJob`, `revealPath`, формат и формы слов, `useNavigation`, `useDelayedFlag`).
- Produces:
  - `IconAction({ label, icon, onClick, disabled? })`: иконочная кнопка с `aria-label` и подсказкой.
  - `ItemError({ error, onRetry?, compact? })`: ошибка трека с действиями (`role="alert"`).
  - `JobItems({ job })`, `JobCard({ job })` (`<article aria-label={job.title}>`), `ActiveJobs`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/queue/JobCard.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeItem, makeJob } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { JobCard } from "./JobCard"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

function setup(job: Job) {
  const api = mockApi({
    "POST /api/jobs/j1/pause": () => ({ ...job, state: "paused" }),
    "POST /api/jobs/j1/retry": () => ({ ...job, state: "queued" }),
    "DELETE /api/jobs/j1": () => undefined,
  })
  const client = createTestClient()
  client.setQueryData(keys.jobs, [job])
  renderWithProviders(<JobCard job={job} />, client)
  return { api, client }
}

describe("JobCard", () => {
  it("идущий плейлист: статус, скорость, время, треки раскрываются", async () => {
    const items = [
      makeItem({ id: "a", idx: 0, state: "done", progress: 1, final_path: "C:\\lib\\a.opus" }),
      makeItem({ id: "b", idx: 1, state: "downloading", progress: 0.5, speed: 1024, eta: 30 }),
      makeItem({ id: "c", idx: 2, state: "downloading", progress: 0.2, speed: 512, eta: 90 }),
    ]
    setup(
      makeJob({
        state: "running",
        kind: "playlist",
        mode: "album",
        items,
        counts: { total: 3, done: 1, failed: 0, active: 2, queued: 0 },
      }),
    )
    expect(screen.getByText("Загрузка: 1 из 3")).toBeInTheDocument()
    expect(screen.getByText(/^1,5.КБ\/с$/)).toBeInTheDocument()
    expect(screen.getByText("осталось 1:30")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Треки (3)" }))
    expect(screen.getAllByRole("listitem")).toHaveLength(3)
    expect(screen.getByText("В библиотеке")).toBeInTheDocument()
  })

  it("пауза отправляет команду и обновляет кэш", async () => {
    const { api, client } = setup(makeJob({ state: "running" }))
    await userEvent.click(screen.getByRole("button", { name: "Пауза" }))
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.method === "POST" && call.path === "/api/jobs/j1/pause")).toBe(true),
    )
    await vi.waitFor(() => expect(client.getQueryData<Job[]>(keys.jobs)?.[0].state).toBe("paused"))
  })

  it("ошибка трека с действием и повтором", async () => {
    const error = { code: "sign_in", message: "YouTube просит войти", action: "enable_cookies" }
    const { api } = setup(makeJob({ state: "failed", items: [makeItem({ state: "failed", error })] }))
    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent("YouTube просит войти")
    await userEvent.click(within(alert).getByRole("button", { name: "Повторить" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/jobs/j1/retry")).toBe(true))
    await userEvent.click(within(alert).getByRole("button", { name: "Настроить cookies" }))
    expect(useNavigation.getState()).toMatchObject({ section: "settings", tabs: { settings: "download" } })
  })

  it("требует решения ведёт в организацию", async () => {
    setup(makeJob({ state: "done", organize_state: "needs_decision" }))
    await userEvent.click(screen.getByRole("button", { name: "Перейти к решению" }))
    expect(useNavigation.getState()).toMatchObject({ section: "organize", tabs: { organize: "decisions" } })
  })

  it("готовое задание убирается из списка", async () => {
    const { api, client } = setup(makeJob({ state: "done", organize_state: "done" }))
    expect(screen.queryByRole("button", { name: "Пауза" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Убрать из списка" }))
    await vi.waitFor(() => expect(client.getQueryData<Job[]>(keys.jobs)).toEqual([]))
    expect(api.calls.at(-1)).toMatchObject({ method: "DELETE", path: "/api/jobs/j1" })
  })
})
```

**File:** `app/src/features/queue/ActiveJobs.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeJob } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { ActiveJobs } from "./ActiveJobs"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("ActiveJobs", () => {
  it("пустая очередь предлагает перейти к загрузке", async () => {
    mockApi({ "GET /api/jobs": () => [] })
    renderWithProviders(<ActiveJobs />)
    await userEvent.click(await screen.findByRole("button", { name: "Перейти к загрузке" }))
    expect(useNavigation.getState().section).toBe("download")
  })

  it("показывает задания и очищает завершённые", async () => {
    const api = mockApi({
      "GET /api/jobs": () => [
        makeJob({ id: "a", state: "running", title: "Идёт" }),
        makeJob({ id: "b", state: "done", organize_state: "done", title: "Завершено" }),
      ],
      "POST /api/jobs/clear-finished": () => ({ removed: 1 }),
    })
    renderWithProviders(<ActiveJobs />)
    expect(await screen.findByRole("article", { name: "Идёт" })).toBeInTheDocument()
    expect(screen.getByRole("article", { name: "Завершено" })).toBeInTheDocument()
    expect(screen.getByText("1 задание в работе")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Очистить завершённые" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/jobs/clear-finished")).toBe(true))
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./JobCard`, `./ActiveJobs`.

- [ ] **Step 3: Общие кусочки: иконочная кнопка и ошибка трека**

**File:** `app/src/components/common/IconAction.tsx`

```tsx
import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

interface IconActionProps {
  label: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
}

/** Иконочная кнопка с подписью для экранных дикторов и подсказкой. */
export function IconAction({ label, icon: Icon, onClick, disabled = false }: IconActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={label} disabled={disabled} onClick={onClick}>
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
```

**File:** `app/src/features/queue/ItemError.tsx`

```tsx
import { OctagonAlert } from "lucide-react"
import { toast } from "sonner"
import type { ErrorInfo } from "@/api/types"
import { errorActions } from "@/components/common/ErrorNotice"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"

interface ItemErrorProps {
  error: ErrorInfo
  onRetry?: () => void
  compact?: boolean
}

/** Ошибка загрузки трека: понятный текст и действие (cookies, прокси, инструменты, повтор). */
export function ItemError({ error, onRetry, compact = false }: ItemErrorProps) {
  const navigate = useNavigation((state) => state.navigate)
  const actions = errorActions(error.action, navigate, onRetry)
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-lg bg-destructive/8 text-small",
        compact ? "mt-1 px-2 py-1" : "mt-3 px-3 py-2",
      )}
    >
      <OctagonAlert className="size-4 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
      <span className="min-w-0 flex-1">{error.message}</span>
      {actions.map((action) => (
        <Button
          key={action.label}
          size="xs"
          variant="outline"
          onClick={() =>
            void Promise.resolve(action.run()).catch((cause: unknown) =>
              toast.error(cause instanceof Error ? cause.message : String(cause)),
            )
          }
        >
          {action.label}
        </Button>
      ))}
    </div>
  )
}
```

- [ ] **Step 4: Треки, карточка, очередь**

**File:** `app/src/features/queue/JobItems.tsx`

```tsx
import { FolderOpen } from "lucide-react"
import { type JobCommand, useJobCommand } from "@/api/jobs"
import type { Job, JobItem } from "@/api/types"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { formatSpeed } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { ItemError } from "./ItemError"
import { itemStatus } from "./status"

/** Треки плейлиста внутри карточки: состояние каждого, прогресс, ошибки. */
export function JobItems({ job }: { job: Job }) {
  const command = useJobCommand()
  const retry = (name: JobCommand) => command.mutate({ id: job.id, command: name })
  return (
    <ol aria-label={`Треки: ${job.title}`} className="mt-1 grid gap-0.5">
      {job.items.map((item) => (
        <ItemRow key={item.id} item={item} onRetry={() => retry("retry")} />
      ))}
    </ol>
  )
}

function ItemRow({ item, onRetry }: { item: JobItem; onRetry: () => void }) {
  const status = itemStatus(item)
  const title = item.tags.title ?? item.title ?? item.url
  const path = item.final_path ?? (item.state === "done" ? item.file_path : null)
  return (
    <li className="rounded-lg px-2 py-1.5 transition-colors duration-120 hover:bg-accent/60">
      <div className="flex items-center gap-3">
        <span className="w-6 shrink-0 text-right text-caption text-muted-foreground tabular-nums">{item.idx + 1}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-small">{title}</p>
          {item.state === "downloading" && (
            <ProgressBar value={item.progress} label={`Прогресс: ${title}`} className="mt-1" />
          )}
        </div>
        {item.state === "downloading" && item.speed ? (
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">{formatSpeed(item.speed)}</span>
        ) : null}
        <StatusBadge tone={status.tone} icon={status.icon} spin={status.spin}>
          {status.label}
        </StatusBadge>
        {path && (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Показать в проводнике: ${title}`}
            title="Показать в проводнике"
            onClick={() => void revealPath(path)}
          >
            <FolderOpen />
          </Button>
        )}
      </div>
      {item.state === "failed" && item.error && <ItemError error={item.error} onRetry={onRetry} compact />}
    </li>
  )
}
```

**File:** `app/src/features/queue/JobCard.tsx`

```tsx
import { ChevronDown, CircleHelp, FolderOpen, type LucideIcon, Pause, Play, RotateCw, Trash2, X } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type JobCommand, useJobCommand, useRemoveJob } from "@/api/jobs"
import type { Job } from "@/api/types"
import { CoverArt } from "@/components/common/CoverArt"
import { IconAction } from "@/components/common/IconAction"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { TRACKS, countLabel, formatDuration, formatRelative, formatSpeed } from "@/lib/format"
import { revealPath } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { ItemError } from "./ItemError"
import { JobItems } from "./JobItems"
import { type JobAction, jobActions, jobStatus, revealTarget, transferStats } from "./status"

const ACTIONS: Record<Exclude<JobAction, "decide">, { label: string; icon: LucideIcon }> = {
  pause: { label: "Пауза", icon: Pause },
  resume: { label: "Продолжить", icon: Play },
  cancel: { label: "Отменить", icon: X },
  retry: { label: "Повторить", icon: RotateCw },
  reveal: { label: "Показать в проводнике", icon: FolderOpen },
  remove: { label: "Убрать из списка", icon: Trash2 },
}

function failureText(error: unknown): string {
  return error instanceof Error ? error.message : "Действие не удалось"
}

/** Карточка задания: обложка, статус, прогресс, скорость, действия; плейлист раскрывается до треков. */
export function JobCard({ job }: { job: Job }) {
  const status = jobStatus(job)
  const stats = transferStats(job)
  const command = useJobCommand()
  const remove = useRemoveJob()
  const navigate = useNavigation((state) => state.navigate)
  const [open, setOpen] = useState(false)
  const playlist = job.kind === "playlist"
  const inFlight = job.state === "queued" || job.state === "running" || job.state === "paused"
  const failure = playlist ? null : (job.items.find((item) => item.state === "failed" && item.error)?.error ?? null)
  const busy = command.isPending || remove.isPending

  const send = (name: JobCommand) =>
    command.mutate({ id: job.id, command: name }, { onError: (error) => toast.error(failureText(error)) })

  const perform = (action: JobAction) => {
    switch (action) {
      case "pause":
      case "resume":
      case "cancel":
      case "retry":
        send(action)
        return
      case "remove":
        remove.mutate(job.id, { onError: (error) => toast.error(failureText(error)) })
        return
      case "reveal": {
        const path = revealTarget(job)
        if (path) void revealPath(path).catch((error: unknown) => toast.error(failureText(error)))
        return
      }
      case "decide":
        navigate("organize", "decisions")
    }
  }

  return (
    <article aria-label={job.title} className="rounded-xl border border-border bg-card p-3 animate-rise-in">
      <div className="flex items-center gap-3">
        <CoverArt src={job.thumbnail} rounded="lg" className="size-14" />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="truncate font-medium">{job.title}</h3>
            {playlist && (
              <Badge variant="outline" className="shrink-0 font-normal">
                {job.mode === "album" ? "Альбом" : "Плейлист"}, {countLabel(job.counts.total, TRACKS)}
              </Badge>
            )}
          </div>
          {job.subtitle && <p className="truncate text-small text-muted-foreground">{job.subtitle}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-muted-foreground">
            <StatusBadge tone={status.tone} icon={status.icon} spin={status.spin}>
              {status.label}
            </StatusBadge>
            {stats.speed !== null && <span className="tabular-nums">{formatSpeed(stats.speed)}</span>}
            {stats.eta !== null && <span className="tabular-nums">осталось {formatDuration(stats.eta)}</span>}
            <span>{formatRelative(job.created_at)}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {jobActions(job).map((action) =>
            action === "decide" ? (
              <Button key={action} size="sm" onClick={() => perform(action)}>
                <CircleHelp />
                Перейти к решению
              </Button>
            ) : (
              <IconAction
                key={action}
                label={ACTIONS[action].label}
                icon={ACTIONS[action].icon}
                disabled={busy}
                onClick={() => perform(action)}
              />
            ),
          )}
        </div>
      </div>
      {inFlight && (
        <ProgressBar
          value={job.progress}
          label={`Прогресс: ${job.title}`}
          tone={job.state === "paused" ? "muted" : "primary"}
          className="mt-3"
        />
      )}
      {failure && <ItemError error={failure} onRetry={() => send("retry")} />}
      {playlist && (
        <Collapsible open={open} onOpenChange={setOpen} className="mt-2">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
              <ChevronDown className={cn("transition-transform duration-180", open && "rotate-180")} />
              Треки ({job.counts.total})
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <JobItems job={job} />
          </CollapsibleContent>
        </Collapsible>
      )}
    </article>
  )
}
```

**File:** `app/src/features/queue/ActiveJobs.tsx`

```tsx
import { ListMusic } from "lucide-react"
import { toast } from "sonner"
import { isActiveJob } from "@/api/cache"
import { useClearFinished, useJobs } from "@/api/jobs"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { JOBS, countLabel } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"
import { JobCard } from "./JobCard"

/** Вкладка «Активные»: задания очереди, пока их не очистили. */
export function ActiveJobs() {
  const jobs = useJobs()
  const clear = useClearFinished()
  const navigate = useNavigation((state) => state.navigate)
  const slow = useDelayedFlag(jobs.isPending, 300)

  if (jobs.isPending) return slow ? <JobsSkeleton /> : null
  if (jobs.isError) return <ErrorNotice error={jobs.error} onRetry={() => void jobs.refetch()} />
  if (!jobs.data.length) {
    return (
      <EmptyState
        icon={ListMusic}
        title="Очередь пуста"
        description="Поставленные загрузки появятся здесь, а скачанное останется в истории"
        action={<Button onClick={() => navigate("download")}>Перейти к загрузке</Button>}
      />
    )
  }

  const active = jobs.data.filter(isActiveJob).length
  const finished = jobs.data.length - active
  return (
    <div className="grid gap-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className="text-small text-muted-foreground">
          {active ? `${countLabel(active, JOBS)} в работе` : "Всё скачано"}
        </p>
        {finished > 0 && (
          <Button
            variant="ghost"
            size="sm"
            disabled={clear.isPending}
            onClick={() =>
              clear.mutate(undefined, {
                onSuccess: (result) => toast.success(`Убрано из списка: ${result.removed}`),
                onError: (error) => toast.error(error instanceof Error ? error.message : "Не удалось очистить"),
              })
            }
          >
            Очистить завершённые
          </Button>
        )}
      </div>
      {jobs.data.map((job) => (
        <JobCard key={job.id} job={job} />
      ))}
    </div>
  )
}

function JobsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю очередь" className="grid gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-xl border border-border p-3">
          <Skeleton className="size-14 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add job cards with actions, per-track state and the active queue tab" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: История и экран «Очередь» целиком

**Files:**
- Create: `app/src/features/queue/HistoryList.tsx`
- Modify: `app/src/features/queue/QueuePage.tsx` (целиком)
- Test: `app/src/features/queue/HistoryList.test.tsx`, `app/src/features/queue/QueuePage.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`useHistory`, `HISTORY_PAGE`), Task 2 (`ActiveJobs`, `IconAction`), план 3b (`CoverArt`, `PlayButton`, `ErrorNotice`, `useDebouncedValue`, `makeHistoryItem`, `mockApi`), план 3a (`Page`, `PageHeader`, `CountBadge`, `EmptyState`, `Tabs`, `useActiveJobs`, `fileAudioUrl`, `fileCoverUrl`, `openUrl`, `revealPath`, `formatRelative`).
- Produces: `HistoryList`, `QueuePage` с вкладками `active` и `history` (вкладка хранится в `useNavigation.tabs.queue`).

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/queue/HistoryList.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeHistoryItem } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { HistoryList } from "./HistoryList"

function page(offset: number, count: number) {
  return Array.from({ length: count }, (_, index) =>
    makeHistoryItem({ item_id: `i${offset + index}`, title: `Трек ${offset + index}` }),
  )
}

describe("HistoryList", () => {
  it("подгружает страницы и ищет заново с начала", async () => {
    const requests: URLSearchParams[] = []
    mockApi({
      "GET /api/history": ({ url }) => {
        requests.push(url.searchParams)
        if (url.searchParams.get("q")) return [makeHistoryItem({ item_id: "found", title: "Найденный" })]
        return Number(url.searchParams.get("offset")) === 0 ? page(0, 50) : page(50, 10)
      },
    })
    renderWithProviders(<HistoryList />)
    expect(await screen.findByText("Трек 0")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Показать ещё" }))
    expect(await screen.findByText("Трек 59")).toBeInTheDocument()
    expect(requests.at(-1)?.get("offset")).toBe("50")
    expect(screen.queryByRole("button", { name: "Показать ещё" })).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText("Поиск по истории"), "Найд")
    expect(await screen.findByText("Найденный")).toBeInTheDocument()
    expect(requests.at(-1)?.get("q")).toBe("Найд")
    expect(requests.at(-1)?.get("offset")).toBe("0")
  })

  it("удалённый файл помечен и не предлагает послушать", async () => {
    mockApi({ "GET /api/history": () => [makeHistoryItem({ exists: false, title: "Пропавший" })] })
    renderWithProviders(<HistoryList />)
    expect(await screen.findByText("Пропавший")).toBeInTheDocument()
    expect(screen.getByText(/^Файла больше нет/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Слушать/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть источник" })).toBeInTheDocument()
  })

  it("пустая история", async () => {
    mockApi({ "GET /api/history": () => [] })
    renderWithProviders(<HistoryList />)
    await vi.waitFor(() => expect(screen.getByText("Здесь появится всё скачанное")).toBeInTheDocument())
  })
})
```

**File:** `app/src/features/queue/QueuePage.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeHistoryItem, makeJob } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { QueuePage } from "./QueuePage"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("QueuePage", () => {
  it("вкладки «Активные» и «История», выбор запоминается", async () => {
    mockApi({
      "GET /api/jobs": () => [makeJob({ state: "running", title: "Идёт" })],
      "GET /api/history": () => [makeHistoryItem({ title: "Старый трек" })],
    })
    renderWithProviders(<QueuePage />)
    expect(await screen.findByRole("article", { name: "Идёт" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("tab", { name: "История" }))
    expect(await screen.findByText("Старый трек")).toBeInTheDocument()
    expect(useNavigation.getState().tabs.queue).toBe("history")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находится `./HistoryList`; `QueuePage` ещё заготовка без вкладок.

- [ ] **Step 3: История и экран**

**File:** `app/src/features/queue/HistoryList.tsx`

```tsx
import { ExternalLink, FolderOpen, History } from "lucide-react"
import { useState } from "react"
import { fileAudioUrl, fileCoverUrl } from "@/api/client"
import type { HistoryItem } from "@/api/downloads"
import { useHistory } from "@/api/jobs"
import { CoverArt } from "@/components/common/CoverArt"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { PlayButton } from "@/features/player/PlayButton"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { formatRelative } from "@/lib/format"
import { openUrl, revealPath } from "@/lib/platform"

const dateTime = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" })

/** Вкладка «История»: всё скачанное с источником и итоговым путём, поиск и подгрузка. */
export function HistoryList() {
  const [search, setSearch] = useState("")
  const query = useDebouncedValue(search.trim(), 300)
  const history = useHistory(query)
  const slow = useDelayedFlag(history.isPending, 300)
  const items = history.data?.pages.flat() ?? []

  return (
    <div className="grid gap-3">
      <Input
        type="search"
        aria-label="Поиск по истории"
        placeholder="Название, исполнитель или альбом"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        className="max-w-sm"
      />
      {history.isPending ? (
        slow ? (
          <HistorySkeleton />
        ) : null
      ) : history.isError ? (
        <ErrorNotice error={history.error} onRetry={() => void history.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title={query ? "Ничего не нашлось" : "Здесь появится всё скачанное"}
          description={query ? "Попробуйте другой запрос" : "С источником и итоговым путём каждого файла"}
        />
      ) : (
        <>
          <ul className="overflow-hidden rounded-xl border border-border bg-card">
            {items.map((item) => (
              <HistoryRow key={item.item_id} item={item} />
            ))}
          </ul>
          {history.hasNextPage && (
            <Button
              variant="outline"
              className="justify-self-center"
              disabled={history.isFetchingNextPage}
              onClick={() => void history.fetchNextPage()}
            >
              {history.isFetchingNextPage ? "Загружаю..." : "Показать ещё"}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function HistoryRow({ item }: { item: HistoryItem }) {
  const path = item.exists ? item.path : null
  const title = item.title ?? "Без названия"
  const meta = [item.artist, item.album].filter(Boolean).join(" · ")
  const location = item.path ? (item.exists ? item.path : `Файла больше нет: ${item.path}`) : "Путь неизвестен"
  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
      <CoverArt src={path ? fileCoverUrl(path) : null} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        {meta && <p className="truncate text-small text-muted-foreground">{meta}</p>}
        <p className="truncate font-mono text-caption text-muted-foreground" title={item.path ?? undefined}>
          {location}
        </p>
      </div>
      <span className="shrink-0 text-caption text-muted-foreground" title={dateTime.format(new Date(item.downloaded_at))}>
        {formatRelative(item.downloaded_at)}
      </span>
      {path && (
        <PlayButton
          size="sm"
          track={{ id: `file:${path}`, src: fileAudioUrl(path) ?? "", title, subtitle: item.artist, cover: fileCoverUrl(path) }}
        />
      )}
      {path && <IconAction label="Показать в проводнике" icon={FolderOpen} onClick={() => void revealPath(path)} />}
      <IconAction label="Открыть источник" icon={ExternalLink} onClick={() => void openUrl(item.source_url)} />
    </li>
  )
}

function HistorySkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю историю" className="overflow-hidden rounded-xl border border-border">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
          <Skeleton className="size-10 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  )
}
```

**File:** `app/src/features/queue/QueuePage.tsx`

```tsx
import { useActiveJobs } from "@/api/queries"
import { CountBadge } from "@/components/common/CountBadge"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useNavigation } from "@/stores/navigation"
import { ActiveJobs } from "./ActiveJobs"
import { HistoryList } from "./HistoryList"

/** Экран «Очередь»: задания в работе и история скачанного. */
export function QueuePage() {
  const tab = useNavigation((state) => state.tabs.queue ?? "active")
  const setTab = useNavigation((state) => state.setTab)
  const active = useActiveJobs().data?.length ?? 0
  return (
    <Page>
      <PageHeader title="Очередь" description="Загрузки в работе и история скачанного." />
      <Tabs value={tab} onValueChange={(value) => setTab("queue", value)}>
        <TabsList>
          <TabsTrigger value="active" className="gap-2 px-3">
            Активные
            {active > 0 && <CountBadge value={active} />}
          </TabsTrigger>
          <TabsTrigger value="history" className="px-3">
            История
          </TabsTrigger>
        </TabsList>
        <TabsContent value="active" className="mt-4">
          <ActiveJobs />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <HistoryList />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Проверка против живого бэкенда**

Поднять `backend-dev` и интерфейс (`app-dev`, а на машине с нехваткой памяти сборку `pnpm vite build --mode development --outDir ../.dev-data/ui` и `app-static`). Поставить в очередь короткий трек и альбом из нескольких треков, проверить: карточки со статусами и прогрессом, раскрытие треков альбома, пауза и продолжение, «Показать в проводнике» у готового (в браузере кнопка ничего не делает: команда только в Tauri), «Очистить завершённые», вкладка «История» с поиском. Найденные расхождения исправляются с тестом.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add download history with search and assemble the queue screen" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- `pnpm test`, `pnpm build`, `pnpm lint` (из `app\`): зелёные.
- Поиск длинного тире по изменённым файлам ничего не находит.
- Проверка против живого бэкенда (Task 3) пройдена.
