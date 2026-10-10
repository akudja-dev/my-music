# План 3e: экран «Организация», разбор папки и журнал

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Экран «Организация» получает вкладку «Разбор папки» (вся библиотека, «Входящие» или любая папка; режимы и источники; анализ без изменений с прогрессом по стадиям, оставшимся временем и «Прервать»; план «было/станет» со сводкой, фильтрами, поиском, раскрывающимися группами, решением спорных групп прямо в разборе и применением выбранного с подтверждением и тостом «Отменить») и вкладку «Журнал» (прогоны с источником и счётчиками, операции прогона, откат через сухой прогон).

**Architecture:** Бэкенд отдаёт список разборов в памяти (`GET /api/organize/runs`), чтобы интерфейс подхватывал идущий разбор. Фронтенд: `api/runs.ts` (типы, хуки, чистые функции кэша разбора), события `run`, `run_group`, `run_progress` дописывают кэш, `stores/runClock.ts` считает время до конца стадии, `stores/currentRun.ts` помнит открытый разбор между вкладками. Подписи в `features/organize/runLabels.ts` и `journalLabels.ts`. Компоненты: `RunSetup`, `RunProgress`, `RunGroupCard`, `RunDecisionDialog`, `RunPlan`, `FolderTab`, `JournalTab`, `JournalDetail`.

**Tech Stack:** React 19, TypeScript 6, @tanstack/react-query 5, zustand 5, shadcn/ui (RadioGroup, ToggleGroup, Switch, Checkbox, Dialog, AlertDialog, Tabs), lucide-react, sonner, Vitest 5 + Testing Library; бэкенд FastAPI, pytest.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`: раздел 4 («Откуда берётся работа», «Вкладки», «План «было/станет»», «Решение по спорной группе»: в ручном разборе выбор попадает в план, «Журнал», «Внутри»), раздел 5 («Экраны»: «Разбор папки» и «Журнал»), раздел 6 (API организации).

**Окружение:** планы 3a-3d выполнены. Команды фронтенда из `app\`: `pnpm vitest run --maxWorkers 2` (памяти мало), `pnpm build`, `pnpm lint`, `pnpm gen:api`. Бэкенд из `backend\`: `.venv\Scripts\python.exe -m pytest -q`.

## Global Constraints

- Вкладки организации: «Требует решения», «Входящие», «Разбор папки», «Журнал».
- Разбор: вся библиотека, «Входящие» или любая папка. Сначала анализ без изменений, потом план и применение выбранного. Режимы: обычный, только отпечаток, только имена. Переключатели обложек, Last.fm, отпечатков.
- Долгий разбор показывает группы по мере готовности, прогресс по стадиям (чтение, отпечатки, опознание и план), «N из M», оставшееся время; его можно прервать.
- План: сводка по статусам; итог выбранного (группы, файлы, переезды, теги, обложки); фильтры по статусу, поиск. Карточка группы: обложка, «было» (папка, N файлов), «станет» (`Pink Floyd / Animals (1977)`), статус и скор с разбивкой. Раскрытая карточка: старое имя, новый путь относительно библиотеки, изменённые теги (старое -> новое), новая обложка. Авто отмечены. «Применить выбранное (N файлов)» с подтверждением, после применения тост «Отменить».
- Спорная группа решается в разборе: выбор попадает в план, файлы меняются только при применении.
- Журнал: дата, источник (загрузка, решение, входящие, разбор папки), перемещено, теги, обложки, «Применён» или «Отменён»; операции прогона из jsonl (бэкенд отдаёт до 1000, дальше пометка). «Отменить прогон»: сначала сухой прогон со счётчиками, затем выполнение.
- API: `GET /organize/runs`, `POST /organize/runs`, `GET /organize/runs/{id}`, `POST /organize/runs/{id}/{resolve|apply|cancel}`, `DELETE /organize/runs/{id}`, `GET /organize/journals`, `GET /organize/journals/{name}`, `POST /organize/journals/{name}/undo`. События: `run` (без групп), `run_group`, `run_progress`, `journals`.
- Статус иконкой и текстом; скелетоны для загрузки дольше 300 мс; пустые состояния с действием; у сеток явные колонки; тексты по-русски, без длинного тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Разбор большой папки (сотни групп): список показывается порциями по 50 с «Показать ещё», фильтр и поиск работают по всем группам. Тест: `RunPlan` (Task 3).
2. Пользователь ушёл на другую вкладку или интерфейс перезагрузился: текущий разбор подхватывается из стора или из списка разборов бэкенда. Тест: `FolderTab` (Task 4).
3. Спорную группу решили в разборе: она становится «Выбрано», отмечается и входит в итог применения. Тест: `RunPlan` (Task 3).
4. Разбор прерван: разобранные группы остаются, их можно применить; «Новый разбор» убирает старый и открывает настройку. Тест: `FolderTab` (Task 4).
5. Откат прогона из журнала: сначала видно, что вернётся (сухой прогон), отменённый прогон помечен и второй раз не предлагается. Тест: `JournalTab` (Task 5).

---

### Task 1: Список разборов в бэкенде; данные разборов и журнала, события, часы стадий

**Files:**
- Modify: `backend/mymusic/organize/runs.py` (`ManualRuns.all`), `backend/mymusic/api/organize_api.py` (`GET /organize/runs`)
- Test: `backend/tests/test_api_organize.py`
- Create: `app/src/api/runs.ts`, `app/src/stores/runClock.ts`, `app/src/stores/currentRun.ts`, `app/src/features/organize/runLabels.ts`, `app/src/features/organize/journalLabels.ts`
- Modify: `app/src/api/schema.d.ts` (генерация), `app/src/api/queries.ts` (ключи), `app/src/app/useEventSync.ts` (целиком), `app/src/test/fixtures.ts` (фабрики разбора и журнала)
- Test: `app/src/api/runs.test.ts`, `app/src/stores/runClock.test.ts`, `app/src/features/organize/runLabels.test.ts`, `app/src/features/organize/journalLabels.test.ts`, `app/src/app/useEventSync.test.tsx` (целиком)

**Interfaces:**
- Consumes: `api`, `call`; `keys`, `useBackendReady`; `Group`, `Choice`, `undoRun` (`@/api/organize`); `Schema`, `EventPayloads`; `StatusTone`; фикстуры `makeGroup`, `makeCandidate`.
- Produces:
  - Бэкенд: `ManualRuns.all() -> list[RunDTO]` (новые первыми, без групп); `GET /api/organize/runs`.
  - `api/runs.ts`: типы `Run`, `RunEvent`, `RunProgress`, `ApplyResult`, `Plan`, `TrackPlan`, `Journal`, `JournalDetail`, `JournalEntry`, `UndoCounts`, `RunSettings`, `RunMode`; чистые функции `mergeRun(cached, event)`, `upsertGroup(run, group)`, `patchProgress(run, event)`, `markApplied(run, ids)`; хуки `useRuns()`, `useRun(runId | null)`, `useStartRun()`, `useCancelRun()`, `useDisposeRun()`, `useResolveInRun(runId)` (`mutateAsync({ groupId, choice })` -> группа), `useApplyRun(runId)` (`mutateAsync(groupIds)` -> `ApplyResult`), `useJournals()`, `useJournal(name | null)`, `useUndoJournal()` (`mutateAsync({ name, dryRun })` -> счётчики).
  - `keys.runs`, `keys.run(id)`, `keys.journal(name)`.
  - `stores/runClock.ts`: `estimateEta(startedAt, now, current, total) -> number | null`, `useRunClock` (`clocks[runId] = { stage, startedAt, eta }`, `tick(event, now?)`).
  - `stores/currentRun.ts`: `useCurrentRun` (`runId`, `setup`, `open(runId)`, `startOver()`).
  - `useEventSync`: `run` сливается с кэшем разбора (группы сохраняются), `run_group` добавляет или заменяет группу, `run_progress` обновляет стадию и счётчики и тикает часы.
  - `runLabels.ts`: `type GroupStatusView`, `GROUP_STATUS_ORDER`, `groupStatus(status)`, `selectable(group)`, `preselected(group)`, `type SelectionTotals`, `selectionTotals(groups, isSelected)`, `stageLabel(stage)`, `runStages(mode)`, `runStateLabel(state)`, `modeLabel(mode)`, `relativeTo(path, root)`, `joinPath(root, name)`, `prettyPath(path)`, `fileName(path)`, `groupMatches(group, status, query)`, `tagFieldLabel(field)`, `formatTagValue(value)`.
  - `journalLabels.ts`: `journalSource(source)`, `operationLabel(op)`, `journalCounts(journal) -> { moved, tagged, covers }`.
  - Фикстуры: `makeTrackPlan`, `makePlan`, `makeRun`, `makeJournal`.

- [ ] **Step 1: Бэкенд: тест на список разборов**

**Edit:** `backend/tests/test_api_organize.py`, функция `test_runs_endpoints`:

1. После строки `run = client.post("/api/organize/runs", json={"root": str(old)}).json()` добавить:

```python
    assert [item["id"] for item in client.get("/api/organize/runs").json()] == [run["id"]]
```

2. После строки `assert client.delete(f"/api/organize/runs/{run['id']}").status_code == 204` добавить:

```python
    assert client.get("/api/organize/runs").json() == []
```

Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q tests/test_api_organize.py`
Expected: FAIL: `GET /api/organize/runs` отвечает 405.

- [ ] **Step 2: Бэкенд: список разборов**

**Edit:** `backend/mymusic/organize/runs.py`: после метода `get` добавить:

```python
    def all(self) -> list[RunDTO]:
        """Разборы в памяти, новые первыми, без групп: интерфейс подхватывает идущий разбор."""
        with self._lock:
            runs = list(self._runs.values())
        return [self.dto(run, include_groups=False) for run in reversed(runs)]
```

**Edit:** `backend/mymusic/api/organize_api.py`: перед маршрутом `@router.get("/organize/runs/{run_id}", response_model=RunDTO)` добавить:

```python
@router.get("/organize/runs", response_model=list[RunDTO])
def list_runs(ctx: AppContext = Depends(get_ctx)):
    return ctx.organizer.manual.all()


```

Run (из `backend\`): `.venv\Scripts\python.exe -m pytest -q`
Expected: PASS, весь набор.

Run (из `app\`): `pnpm gen:api`
Expected: `schema.d.ts обновлён`.

- [ ] **Step 3: Фикстуры разбора и журнала**

**Edit:** `app/src/test/fixtures.ts`:

1. После строки `import type { Group, GroupFile, InboxFile, TrackRef } from "@/api/organize"` добавить:

```ts
import type { Journal, Plan, Run, TrackPlan } from "@/api/runs"
```

2. В конец файла добавить:

```ts
export function makeTrackPlan(overrides: Partial<TrackPlan> = {}): TrackPlan {
  return {
    source: "C:\\Old\\Band - Song.mp3",
    target: "C:\\Music\\Band\\Album (2001)\\01 - Song.mp3",
    target_relative: "Band\\Album (2001)\\01 - Song.mp3",
    moves: true,
    changes: [{ field: "album", old: null, new: "Album" }],
    new_art: true,
    ...overrides,
  }
}

export function makePlan(overrides: Partial<Plan> = {}): Plan {
  return {
    cover_url: null,
    cover_source: null,
    target_dir: "Band\\Album (2001)",
    tracks: [makeTrackPlan()],
    files_moved: 1,
    tags_changed: 1,
    ...overrides,
  }
}

export function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    id: "run1",
    root: "C:\\Old",
    mode: "normal",
    state: "analyzing",
    error: null,
    created_at: "2026-10-10T12:00:00",
    stage: "scan",
    current: 0,
    total: null,
    problems: [],
    summary: {},
    groups: [],
    unreadable: [],
    journals: [],
    ...overrides,
  }
}

export function makeJournal(overrides: Partial<Journal> = {}): Journal {
  return {
    name: "run-20261010-120000.jsonl",
    created_at: "2026-10-10T12:00:00",
    source: "manual",
    title: "Old",
    job_id: null,
    root: "C:\\Music",
    counts: { groups: 1, files_moved: 3, files_tagged: 3, covers_embedded: 1, covers_written: 0, missing: 0 },
    undone_at: null,
    ...overrides,
  }
}
```

- [ ] **Step 4: Write the failing tests**

**File:** `app/src/api/runs.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeGroup, makeRun } from "@/test/fixtures"
import { markApplied, mergeRun, patchProgress, upsertGroup } from "./runs"

describe("кэш разбора", () => {
  it("событие run сохраняет группы; группа встаёт на своё место или в конец", () => {
    const run = makeRun({ groups: [makeGroup({ group_id: "a" })] })
    expect(mergeRun(run, makeRun({ state: "ready", groups: [] }))).toMatchObject({ state: "ready" })
    expect(mergeRun(run, makeRun({ groups: [] }))?.groups.map((group) => group.group_id)).toEqual(["a"])
    expect(mergeRun(undefined, makeRun())).toBeUndefined()
    const changed = upsertGroup(run, makeGroup({ group_id: "a", status: "chosen" }))
    expect(changed?.groups.map((group) => [group.group_id, group.status])).toEqual([["a", "chosen"]])
    expect(upsertGroup(run, makeGroup({ group_id: "b" }))?.groups.map((group) => group.group_id)).toEqual(["a", "b"])
    expect(upsertGroup(undefined, makeGroup())).toBeUndefined()
  })

  it("прогресс и применённые группы", () => {
    const run = makeRun({ groups: [makeGroup({ group_id: "a" }), makeGroup({ group_id: "b" })] })
    const progress = { run_id: run.id, stage: "identify", current: 3, total: 9, message: "" }
    expect(patchProgress(run, progress)).toMatchObject({ stage: "identify", current: 3, total: 9 })
    expect(markApplied(run, ["b"])?.groups.map((group) => group.applied)).toEqual([false, true])
  })
})
```

**File:** `app/src/stores/runClock.test.ts`

```ts
import { beforeEach, describe, expect, it } from "vitest"
import { estimateEta, useRunClock } from "./runClock"

beforeEach(() => {
  useRunClock.setState({ clocks: {} })
})

describe("estimateEta", () => {
  it("по скорости с начала стадии; рано, в начале и в конце оценки нет", () => {
    expect(estimateEta(0, 10_000, 10, 30)).toBe(20)
    expect(estimateEta(0, 1_000, 1, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 0, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 30, 30)).toBeNull()
    expect(estimateEta(0, 10_000, 5, null)).toBeNull()
  })
})

describe("useRunClock", () => {
  it("смена стадии перезапускает часы", () => {
    const { tick } = useRunClock.getState()
    tick({ run_id: "r", stage: "scan", current: 1, total: 10, message: "" }, 0)
    tick({ run_id: "r", stage: "scan", current: 5, total: 10, message: "" }, 10_000)
    expect(useRunClock.getState().clocks.r).toMatchObject({ stage: "scan", startedAt: 0, eta: 10 })
    tick({ run_id: "r", stage: "identify", current: 1, total: 4, message: "" }, 12_000)
    expect(useRunClock.getState().clocks.r).toMatchObject({ stage: "identify", startedAt: 12_000, eta: null })
  })
})
```

**File:** `app/src/features/organize/runLabels.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeGroup, makePlan, makeTrackPlan } from "@/test/fixtures"
import {
  fileName,
  formatTagValue,
  groupMatches,
  groupStatus,
  joinPath,
  preselected,
  prettyPath,
  relativeTo,
  runStages,
  selectable,
  selectionTotals,
  stageLabel,
  tagFieldLabel,
} from "./runLabels"

describe("группы разбора", () => {
  it("статус, отметка по умолчанию и что вообще можно применить", () => {
    expect(groupStatus("auto")).toMatchObject({ label: "Надёжно", tone: "success" })
    expect(groupStatus("ask").label).toBe("Спорно")
    expect(groupStatus("strange").label).toBe("strange")
    const auto = makeGroup({ status: "auto", applicable: true })
    expect(selectable(auto) && preselected(auto)).toBe(true)
    expect(preselected(makeGroup({ status: "unsorted", applicable: true }))).toBe(false)
    expect(selectable(makeGroup({ status: "auto", applicable: true, applied: true }))).toBe(false)
    expect(selectable(makeGroup({ status: "ask", applicable: false }))).toBe(false)
  })

  it("итог выбранного: группы, файлы, переезды, теги, обложки", () => {
    const tracks = [makeTrackPlan(), makeTrackPlan({ source: "b", moves: false, new_art: false })]
    const a = makeGroup({ group_id: "a", applicable: true, plan: makePlan({ tracks, files_moved: 1, tags_changed: 2 }) })
    const b = makeGroup({ group_id: "b", applicable: true, plan: makePlan() })
    expect(selectionTotals([a, b], (group) => group.group_id === "a")).toEqual({
      groups: 1,
      files: 2,
      moved: 1,
      tagged: 2,
      covers: 1,
    })
  })

  it("фильтр по статусу и поиск по названию или папке", () => {
    const group = makeGroup({ status: "auto", title: "Pink Floyd - Animals", source_dir: "C:\\Old\\PF" })
    expect(groupMatches(group, null, "")).toBe(true)
    expect(groupMatches(group, "ask", "")).toBe(false)
    expect(groupMatches(group, "auto", "animals")).toBe(true)
    expect(groupMatches(group, null, "old\\pf")).toBe(true)
    expect(groupMatches(group, null, "zzz")).toBe(false)
  })
})

describe("стадии и пути", () => {
  it("стадии по режиму и их подписи", () => {
    expect(runStages("normal")).toEqual(["scan", "identify"])
    expect(runStages("fingerprint_only")).toEqual(["scan", "fingerprint", "identify"])
    expect(stageLabel("scan")).toBe("Чтение файлов")
    expect(stageLabel(null)).toBe("Подготовка")
  })

  it("пути относительно корня, склейка, красивый вид, имя файла", () => {
    expect(relativeTo("C:\\Old\\Pink Floyd", "C:\\Old")).toBe("Pink Floyd")
    expect(relativeTo("c:\\old", "C:\\Old\\")).toBe(".")
    expect(relativeTo("D:\\Other", "C:\\Old")).toBe("D:\\Other")
    expect(joinPath("C:\\Music\\", "_inbox")).toBe("C:\\Music\\_inbox")
    expect(prettyPath("Pink Floyd\\Animals (1977)")).toBe("Pink Floyd / Animals (1977)")
    expect(fileName("C:\\Old\\a b.mp3")).toBe("a b.mp3")
  })

  it("теги для показа «старое -> новое»", () => {
    expect(tagFieldLabel("albumartist")).toBe("Исполнитель альбома")
    expect(tagFieldLabel("custom")).toBe("custom")
    expect(formatTagValue(null)).toBe("пусто")
    expect(formatTagValue("")).toBe("пусто")
    expect(formatTagValue(1977)).toBe("1977")
  })
})
```

**File:** `app/src/features/organize/journalLabels.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeJournal } from "@/test/fixtures"
import { journalCounts, journalSource, operationLabel } from "./journalLabels"

describe("журнал", () => {
  it("источник, операция и счётчики", () => {
    expect(journalSource("decision")).toBe("Решение")
    expect(journalSource("manual")).toBe("Разбор папки")
    expect(journalSource("other")).toBe("Прогон")
    expect(operationLabel("move")).toBe("Перемещён")
    expect(operationLabel("rmdir")).toBe("Удалена пустая папка")
    expect(journalCounts(makeJournal())).toEqual({ moved: 3, tagged: 3, covers: 1 })
    expect(journalCounts(makeJournal({ counts: { files_moved: "x" } }))).toEqual({ moved: 0, tagged: 0, covers: 0 })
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
import type { Run } from "@/api/runs"
import type { Job } from "@/api/types"
import { notifyInBackground } from "@/lib/platform"
import { useOrganizer } from "@/stores/organizer"
import { useRunClock } from "@/stores/runClock"
import { makeGroup, makeItem, makeJob, makeRun } from "@/test/fixtures"
import { FakeSocket } from "@/test/fake-socket"
import { createTestClient } from "@/test/render"
import { useEventSync } from "./useEventSync"

vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform")>()),
  notifyInBackground: vi.fn(async () => undefined),
}))

const idleOrganizer = useOrganizer.getState()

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
  useOrganizer.setState(idleOrganizer, true)
  useRunClock.setState({ clocks: {} })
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

  it("убранное из очереди задание не возвращается в список, история обновляется", () => {
    const { client, server } = setup()
    client.setQueryData(keys.jobs, [makeJob({ state: "done" }), makeJob({ id: "other", state: "done" })])
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done", hidden: true }), ts: 1 })
    expect(client.getQueryData<Job[]>(keys.jobs)?.map((job) => job.id)).toEqual(["other"])
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
    expect(notifyInBackground).not.toHaveBeenCalled()
  })

  it("решения перечитываются по событию", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "decisions", data: { count: 2 }, ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.decisions })
  })

  it("входящие и журнал перечитываются, организатор сообщает, чем занят", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "inbox", data: {}, ts: 1 })
    server.send({ type: "journals", data: {}, ts: 2 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.inbox })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.journals })
    server.send({ type: "organizer", data: { busy: true, task: "Опознаю входящие", queued: 2 }, ts: 3 })
    server.send({
      type: "organizer_progress",
      data: { task: "Входящие", stage: "identify", current: 1, total: 3, message: "Band - Song" },
      ts: 4,
    })
    expect(useOrganizer.getState()).toMatchObject({
      busy: true,
      task: "Опознаю входящие",
      queued: 2,
      progress: { current: 1, total: 3, message: "Band - Song" },
    })
    server.send({ type: "organizer", data: { busy: false, task: null, queued: 0 }, ts: 5 })
    expect(useOrganizer.getState()).toMatchObject({ busy: false, task: null, progress: null })
  })

  it("события разбора дописывают кэш: группы, ход, состояние", () => {
    const { client, server } = setup()
    client.setQueryData(keys.run("run1"), makeRun({ groups: [makeGroup({ group_id: "a" })] }))
    server.send({ type: "run_group", data: { run_id: "run1", group: makeGroup({ group_id: "b" }) }, ts: 1 })
    server.send({
      type: "run_progress",
      data: { run_id: "run1", stage: "identify", current: 2, total: 5, message: "Band - Album" },
      ts: 2,
    })
    server.send({ type: "run", data: makeRun({ state: "ready", stage: "identify", current: 5, total: 5 }), ts: 3 })
    const run = client.getQueryData<Run>(keys.run("run1"))
    expect(run?.groups.map((group) => group.group_id)).toEqual(["a", "b"])
    expect(run).toMatchObject({ state: "ready", current: 5, total: 5 })
    expect(useRunClock.getState().clocks.run1).toMatchObject({ stage: "identify" })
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

- [ ] **Step 5: Run tests to verify they fail**

Run: `pnpm vitest run --maxWorkers 2`
Expected: FAIL: не находятся `./runs`, `./runClock`, `./runLabels`, `./journalLabels`, `@/stores/runClock`.

- [ ] **Step 6: Ключи, API разборов и журнала, часы, текущий разбор**

**Edit:** `app/src/api/queries.ts`: в объекте `keys` строку `journals: ["journals"] as const,` заменить на:

```ts
  journals: ["journals"] as const,
  journal: (name: string) => ["journal", name] as const,
  runs: ["runs"] as const,
  run: (runId: string) => ["run", runId] as const,
```

**File:** `app/src/api/runs.ts`

```ts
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
```

**File:** `app/src/stores/runClock.ts`

```ts
import { create } from "zustand"
import type { RunProgress } from "@/api/runs"

/** Секунд до конца стадии по скорости с её начала; null, пока оценивать рано или нечего. */
export function estimateEta(startedAt: number, now: number, current: number, total: number | null): number | null {
  if (!total || current <= 0 || current >= total) return null
  const elapsed = (now - startedAt) / 1000
  if (elapsed < 2) return null
  return Math.round((elapsed / current) * (total - current))
}

interface RunClock {
  stage: string | null
  startedAt: number
  eta: number | null
}

interface RunClockState {
  clocks: Record<string, RunClock>
  tick: (event: RunProgress, now?: number) => void
}

/** Часы стадий разбора: когда началась текущая стадия и сколько ей осталось. */
export const useRunClock = create<RunClockState>()((set) => ({
  clocks: {},
  tick: (event, now = Date.now()) =>
    set((state) => {
      const previous = state.clocks[event.run_id]
      const startedAt = previous && previous.stage === event.stage ? previous.startedAt : now
      const clock = { stage: event.stage, startedAt, eta: estimateEta(startedAt, now, event.current, event.total) }
      return { clocks: { ...state.clocks, [event.run_id]: clock } }
    }),
}))
```

**File:** `app/src/stores/currentRun.ts`

```ts
import { create } from "zustand"

interface CurrentRunState {
  /** Открытый разбор; null, пока он не выбран: тогда берётся последний из бэкенда. */
  runId: string | null
  /** Пользователь начал заново: показывать настройку, а не последний разбор. */
  setup: boolean
  open: (runId: string) => void
  startOver: () => void
}

/** Какой разбор открыт на вкладке «Разбор папки»; переживает переход между вкладками. */
export const useCurrentRun = create<CurrentRunState>()((set) => ({
  runId: null,
  setup: false,
  open: (runId) => set({ runId, setup: false }),
  startOver: () => set({ runId: null, setup: true }),
}))
```

**File:** `app/src/app/useEventSync.ts`

```ts
import { type QueryClient, useQueryClient } from "@tanstack/react-query"
import { useEffect } from "react"
import { type ItemPatch, patchJobItem, removeJob, upsertJob } from "@/api/cache"
import { type EventSocket, events } from "@/api/events"
import { keys } from "@/api/queries"
import { type Run, mergeRun, patchProgress, upsertGroup } from "@/api/runs"
import type { Job } from "@/api/types"
import { jobMilestone, milestoneKey } from "@/features/queue/status"
import { notifyInBackground } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { useOrganizer } from "@/stores/organizer"
import { useRunClock } from "@/stores/runClock"
import { showNotice } from "./notices"

function patchLists(client: QueryClient, patch: ItemPatch): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => patchJobItem(list, patch))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => patchJobItem(list, patch))
}

function dropJob(client: QueryClient, id: string): void {
  client.setQueryData<Job[]>(keys.jobs, (list) => removeJob(list, id))
  client.setQueryData<Job[]>(keys.activeJobs, (list) => removeJob(list, id))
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
        if (job.state === "done" || job.state === "partial") void client.invalidateQueries({ queryKey: keys.history })
        // Убранное из очереди задание ещё меняется организацией: история да, список нет.
        if (job.hidden) return dropJob(client, job.id)
        const milestone = jobMilestone(seen.get(job.id) ?? cachedMilestone(client, job.id), job)
        seen.set(job.id, milestoneKey(job))
        client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
        if (milestone) void notifyInBackground(milestone.title, milestone.body)
      }),
      socket.on("job_item", (item) => patchLists(client, item)),
      socket.on("job_progress", (progress) => patchLists(client, progress)),
      socket.on("job_removed", ({ id }) => dropJob(client, id)),
      socket.on("decisions", () => void client.invalidateQueries({ queryKey: keys.decisions })),
      // Разбор входящих двигает файлы: пути в истории тоже меняются.
      socket.on("inbox", () => {
        void client.invalidateQueries({ queryKey: keys.inbox })
        void client.invalidateQueries({ queryKey: keys.history })
      }),
      socket.on("journals", () => void client.invalidateQueries({ queryKey: keys.journals })),
      socket.on("organizer", (event) => useOrganizer.getState().setBusy(event)),
      socket.on("organizer_progress", (event) => useOrganizer.getState().setProgress(event)),
      socket.on("run", (run) => client.setQueryData<Run>(keys.run(run.id), (cached) => mergeRun(cached, run))),
      socket.on("run_group", ({ run_id, group }) =>
        client.setQueryData<Run>(keys.run(run_id), (cached) => upsertGroup(cached, group)),
      ),
      socket.on("run_progress", (progress) => {
        client.setQueryData<Run>(keys.run(progress.run_id), (cached) => patchProgress(cached, progress))
        useRunClock.getState().tick(progress)
      }),
      socket.on("notice", (notice) => showNotice(notice, useNavigation.getState().navigate)),
    ]
    return () => {
      for (const stop of stops) stop()
    }
  }, [client, socket])
}
```

- [ ] **Step 7: Подписи разбора и журнала**

**File:** `app/src/features/organize/runLabels.ts`

```ts
import { Check, CircleAlert, CircleCheck, CircleHelp, CircleMinus, CircleSlash, type LucideIcon, UserCheck } from "lucide-react"
import type { Group } from "@/api/organize"
import type { StatusTone } from "@/components/common/StatusBadge"

export interface GroupStatusView {
  label: string
  tone: StatusTone
  icon: LucideIcon
}

const GROUP_STATUS: Record<string, GroupStatusView> = {
  auto: { label: "Надёжно", tone: "success", icon: CircleCheck },
  chosen: { label: "Выбрано", tone: "primary", icon: Check },
  accepted: { label: "Как есть", tone: "info", icon: UserCheck },
  ask: { label: "Спорно", tone: "warning", icon: CircleHelp },
  unsorted: { label: "Не опознано", tone: "muted", icon: CircleMinus },
  skipped: { label: "Пропущено", tone: "muted", icon: CircleSlash },
  error: { label: "Ошибка", tone: "destructive", icon: CircleAlert },
}

/** Статусы групп в порядке сводки и фильтров. */
export const GROUP_STATUS_ORDER = ["auto", "chosen", "accepted", "ask", "unsorted", "skipped", "error"] as const

export function groupStatus(status: string): GroupStatusView {
  return GROUP_STATUS[status] ?? { label: status, tone: "muted", icon: CircleMinus }
}

/** Отмечены сразу: опознанное надёжно, выбранное пользователем и принятое как есть. */
const PRESELECTED = new Set(["auto", "chosen", "accepted"])

/** Есть что записать на диск, и это ещё не записано. */
export function selectable(group: Group): boolean {
  return group.applicable && !group.applied
}

export function preselected(group: Group): boolean {
  return selectable(group) && PRESELECTED.has(group.status)
}

export interface SelectionTotals {
  groups: number
  files: number
  moved: number
  tagged: number
  covers: number
}

/** Итог выбранного для панели применения. */
export function selectionTotals(groups: Group[], isSelected: (group: Group) => boolean): SelectionTotals {
  const totals = { groups: 0, files: 0, moved: 0, tagged: 0, covers: 0 }
  for (const group of groups) {
    if (!group.plan || !selectable(group) || !isSelected(group)) continue
    totals.groups += 1
    totals.files += group.plan.tracks.length
    totals.moved += group.plan.files_moved
    totals.tagged += group.plan.tags_changed
    totals.covers += group.plan.tracks.filter((track) => track.new_art).length
  }
  return totals
}

/** Группа подходит под фильтр по статусу и поиск по названию или папке. */
export function groupMatches(group: Group, status: string | null, query: string): boolean {
  if (status && group.status !== status) return false
  const needle = query.trim().toLocaleLowerCase("ru")
  return !needle || `${group.title} ${group.source_dir}`.toLocaleLowerCase("ru").includes(needle)
}

const STAGES: Record<string, string> = {
  scan: "Чтение файлов",
  fingerprint: "Отпечатки",
  identify: "Опознание и план",
  apply: "Запись",
}

export function stageLabel(stage: string | null): string {
  return stage ? (STAGES[stage] ?? stage) : "Подготовка"
}

/** Стадии разбора для режима: отпечатки отдельной стадией только в режиме «только отпечаток». */
export function runStages(mode: string): string[] {
  return mode === "fingerprint_only" ? ["scan", "fingerprint", "identify"] : ["scan", "identify"]
}

const RUN_STATES: Record<string, string> = {
  analyzing: "Идёт разбор",
  ready: "План готов",
  failed: "Разбор не удался",
  canceled: "Разбор прерван",
}

export function runStateLabel(state: string): string {
  return RUN_STATES[state] ?? state
}

const MODES: Record<string, string> = {
  normal: "Обычный",
  fingerprint_only: "Только отпечаток",
  rename_only: "Только имена",
}

export function modeLabel(mode: string): string {
  return MODES[mode] ?? mode
}

function trimSlashes(path: string): string {
  return path.replace(/[\\/]+$/, "")
}

/** Путь относительно корня для показа; сам корень «.», чужой путь как есть. */
export function relativeTo(path: string, root: string): string {
  const base = trimSlashes(root)
  const lower = path.toLowerCase()
  const baseLower = base.toLowerCase()
  if (trimSlashes(lower) === baseLower) return "."
  if (lower.startsWith(`${baseLower}\\`) || lower.startsWith(`${baseLower}/`)) return path.slice(base.length + 1)
  return path
}

/** Путь внутри папки: корень библиотеки и имя «Входящих». */
export function joinPath(root: string, name: string): string {
  return `${trimSlashes(root)}\\${name}`
}

/** Относительный путь для глаз: «Pink Floyd / Animals (1977)». */
export function prettyPath(path: string): string {
  return path.split(/[\\/]+/).filter(Boolean).join(" / ")
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}

const TAG_FIELDS: Record<string, string> = {
  title: "Название",
  artist: "Исполнитель",
  album: "Альбом",
  albumartist: "Исполнитель альбома",
  tracknumber: "Номер трека",
  tracktotal: "Всего треков",
  discnumber: "Диск",
  disctotal: "Всего дисков",
  date: "Дата",
  year: "Год",
  original_year: "Год оригинала",
  genre: "Жанр",
  label: "Лейбл",
  catalognumber: "Каталожный номер",
  country: "Страна",
  albumtype: "Тип релиза",
  compilation: "Сборник",
}

export function tagFieldLabel(field: string): string {
  return TAG_FIELDS[field] ?? field
}

/** Значение тега для «старое -> новое»: пустое так и называется. */
export function formatTagValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "пусто"
  return String(value)
}
```

**File:** `app/src/features/organize/journalLabels.ts`

```ts
import type { Journal } from "@/api/runs"

const SOURCES: Record<string, string> = {
  download: "Загрузка",
  decision: "Решение",
  inbox: "Входящие",
  manual: "Разбор папки",
}

export function journalSource(source: string): string {
  return SOURCES[source] ?? "Прогон"
}

const OPERATIONS: Record<string, string> = {
  move: "Перемещён",
  tags: "Теги",
  cover_file: "Обложка в папке",
  artist_image: "Фото исполнителя",
  mkdir: "Новая папка",
  rmdir: "Удалена пустая папка",
}

export function operationLabel(op: string): string {
  return OPERATIONS[op] ?? op
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0
}

/** Счётчики прогона: перемещено, теги, обложки (встроенные и cover.jpg). */
export function journalCounts(journal: Pick<Journal, "counts">): { moved: number; tagged: number; covers: number } {
  const counts = journal.counts
  return {
    moved: count(counts.files_moved),
    tagged: count(counts.files_tagged),
    covers: count(counts.covers_embedded) + count(counts.covers_written),
  }
}
```

- [ ] **Step 8: Run tests to verify they pass**

Run: `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 9: Commit**

```bash
git add backend app/src
git commit -m "List manual runs and add run and journal data with run events and stage clocks" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 2: Настройка и ход разбора

**Files:**
- Create: `app/src/features/organize/RunSetup.tsx`, `app/src/features/organize/RunProgress.tsx`
- Test: `app/src/features/organize/RunSetup.test.tsx`, `app/src/features/organize/RunProgress.test.tsx`

**Interfaces:**
- Consumes: `RunSettings`, `RunMode`, `Run` (Task 1); `useSettings`, `keys`; `useRunClock` (Task 1); `joinPath`, `runStages`, `stageLabel` (Task 1); `pickFolder`; `useNavigation`; shadcn `RadioGroup`, `RadioGroupItem`, `ToggleGroup`, `ToggleGroupItem`, `Switch`, `Button`; `SettingRow`, `ProgressBar`; `formatDuration`; фикстуры `makeSettings`, `makeRun`, `makeGroup`.
- Produces:
  - `RunSetup({ pending, onStart(settings) })`: радиокнопки «Вся библиотека», «Входящие», «Другая папка» (кнопка «Выбрать...»), режимы «Обычный», «Только отпечаток», «Только имена», переключатели «Обложки», «Жанры из Last.fm», «Отпечатки AcoustID», кнопка «Начать разбор».
  - `RunProgress({ run, canceling, onCancel })`: раздел «Ход разбора» со стадиями (текущая с `aria-current="step"`), «N из M», «осталось ~м:сс», «Групп разобрано: N», кнопка «Прервать».

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/organize/RunSetup.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { RunSetup } from "./RunSetup"

function setup(root: string | null = "C:\\Music") {
  const onStart = vi.fn()
  const client = createTestClient()
  const settings = makeSettings()
  client.setQueryData(keys.settings, { ...settings, library: { ...settings.library, root } })
  renderWithProviders(<RunSetup pending={false} onStart={onStart} />, client)
  return onStart
}

describe("RunSetup", () => {
  it("по умолчанию вся библиотека; папка, режим и источники уходят в запрос", async () => {
    const onStart = setup()
    expect(screen.getByRole("radio", { name: "Вся библиотека" })).toBeChecked()
    expect(screen.getByText("C:\\Music\\_inbox")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Входящие" }))
    await userEvent.click(screen.getByRole("radio", { name: "Только имена" }))
    expect(screen.getByText(/Без сети/)).toBeInTheDocument()
    expect(screen.getByRole("switch", { name: "Обложки" })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: "Начать разбор" }))
    expect(onStart).toHaveBeenCalledWith({
      root: "C:\\Music\\_inbox",
      mode: "rename_only",
      covers: true,
      lastfm: true,
      fingerprint: true,
    })
  })

  it("без библиотеки разбирается выбранная папка", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("D:\\Old")
    const onStart = setup(null)
    expect(screen.getByRole("radio", { name: "Вся библиотека" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Начать разбор" })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать..." }))
    await userEvent.click(screen.getByRole("switch", { name: "Обложки" }))
    await userEvent.click(screen.getByRole("button", { name: "Начать разбор" }))
    expect(onStart).toHaveBeenCalledWith(expect.objectContaining({ root: "D:\\Old", mode: "normal", covers: false }))
  })
})
```

**File:** `app/src/features/organize/RunProgress.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useRunClock } from "@/stores/runClock"
import { makeGroup, makeRun } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { RunProgress } from "./RunProgress"

beforeEach(() => {
  useRunClock.setState({ clocks: {} })
})

describe("RunProgress", () => {
  it("стадии, «N из M», оставшееся время и «Прервать»", async () => {
    const onCancel = vi.fn()
    useRunClock.setState({ clocks: { run1: { stage: "identify", startedAt: 0, eta: 95 } } })
    const run = makeRun({ stage: "identify", current: 3, total: 12, groups: [makeGroup()] })
    renderWithProviders(<RunProgress run={run} canceling={false} onCancel={onCancel} />)
    expect(screen.getByText("Опознание и план").closest("li")).toHaveAttribute("aria-current", "step")
    expect(screen.getByText("3 из 12")).toBeInTheDocument()
    expect(screen.getByText("осталось ~1:35")).toBeInTheDocument()
    expect(screen.getByText("Групп разобрано: 1")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Прервать" }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it("пока файлы не посчитаны, «N из M» нет", () => {
    renderWithProviders(<RunProgress run={makeRun({ stage: null, total: null })} canceling onCancel={() => {}} />)
    expect(screen.getByText("Считаю файлы...")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Прерываю..." })).toBeDisabled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run --maxWorkers 2 src/features/organize`
Expected: FAIL: не находятся `./RunSetup`, `./RunProgress`.

- [ ] **Step 3: Настройка разбора**

**File:** `app/src/features/organize/RunSetup.tsx`

```tsx
import { Folder, FolderOpen, Inbox, Library, type LucideIcon, Play } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { useSettings } from "@/api/queries"
import type { RunMode, RunSettings } from "@/api/runs"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { pickFolder } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { joinPath } from "./runLabels"

type Target = "library" | "inbox" | "folder"

const MODES: readonly { value: RunMode; label: string; description: string }[] = [
  { value: "normal", label: "Обычный", description: "Теги, названия и отпечатки: опознание по всему, что есть" },
  { value: "fingerprint_only", label: "Только отпечаток", description: "Звук важнее тегов: для файлов с неверными тегами" },
  { value: "rename_only", label: "Только имена", description: "Без сети: аккуратные имена и папки по текущим тегам" },
]

const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

interface RunSetupProps {
  pending: boolean
  onStart: (settings: RunSettings) => void
}

/** Настройка разбора: что разбирать, режим, источники. Сначала только анализ: файлы не трогаются. */
export function RunSetup({ pending, onStart }: RunSetupProps) {
  const settings = useSettings().data
  const navigate = useNavigation((state) => state.navigate)
  const root = settings?.library.root ?? null
  const inbox = root ? joinPath(root, settings?.library.inbox_name ?? "_inbox") : null
  const [target, setTarget] = useState<Target>(root ? "library" : "folder")
  const [folder, setFolder] = useState<string | null>(null)
  const [mode, setMode] = useState<RunMode>("normal")
  const [covers, setCovers] = useState(true)
  const [lastfm, setLastfm] = useState(settings?.organize.use_lastfm ?? true)
  const [fingerprint, setFingerprint] = useState(settings?.organize.use_fingerprint ?? true)
  const ids = { covers: useId(), lastfm: useId(), fingerprint: useId() }
  const path = target === "library" ? root : target === "inbox" ? inbox : folder
  const offline = mode === "rename_only"
  const description = MODES.find((item) => item.value === mode)?.description

  const choose = async () => {
    const picked = await pickFolder("Папка для разбора", folder ?? root ?? undefined)
    if (picked) {
      setFolder(picked)
      setTarget("folder")
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (path && !pending) {
          onStart({ root: path, mode, covers, lastfm, fingerprint: mode === "fingerprint_only" || fingerprint })
        }
      }}
      className="grid grid-cols-1 gap-6"
    >
      <fieldset className="grid grid-cols-1 gap-2">
        <legend className="mb-2 text-subtitle font-semibold">Что разобрать</legend>
        <RadioGroup
          value={target}
          onValueChange={(value) => setTarget(value as Target)}
          className="grid grid-cols-1 gap-2 lg:grid-cols-3"
        >
          <TargetOption value="library" icon={Library} title="Вся библиотека" path={root} disabled={!root} />
          <TargetOption value="inbox" icon={Inbox} title="Входящие" path={inbox} disabled={!root} />
          <TargetOption
            value="folder"
            icon={Folder}
            title="Другая папка"
            path={folder}
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => void choose()}>
                <FolderOpen />
                Выбрать...
              </Button>
            }
          />
        </RadioGroup>
        {!root && (
          <p className="text-small text-muted-foreground">
            Библиотека не выбрана.{" "}
            <button
              type="button"
              className="font-medium text-primary underline-offset-2 hover:underline"
              onClick={() => navigate("settings", "library")}
            >
              Открыть настройки
            </button>
          </p>
        )}
      </fieldset>

      <section aria-labelledby="run-mode" className="grid grid-cols-1 gap-2">
        <h3 id="run-mode" className="text-subtitle font-semibold">
          Режим
        </h3>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Режим"
          value={mode}
          onValueChange={(value) => value && setMode(value as RunMode)}
          className="justify-self-start"
        >
          {MODES.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value} className={SELECTED}>
              {item.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-small text-muted-foreground">{description}</p>
      </section>

      <section aria-labelledby="run-sources" className="grid grid-cols-1 gap-1">
        <h3 id="run-sources" className="mb-1 text-subtitle font-semibold">
          Источники
        </h3>
        <SettingRow title="Обложки" description="Найти и встроить официальные обложки" htmlFor={ids.covers}>
          <Switch id={ids.covers} checked={covers} disabled={offline} onCheckedChange={setCovers} />
        </SettingRow>
        <SettingRow title="Жанры из Last.fm" description="Нужен ключ Last.fm в настройках" htmlFor={ids.lastfm}>
          <Switch id={ids.lastfm} checked={lastfm} disabled={offline} onCheckedChange={setLastfm} />
        </SettingRow>
        <SettingRow
          title="Отпечатки AcoustID"
          description="Опознание по звуку, нужен fpcalc и ключ AcoustID"
          htmlFor={ids.fingerprint}
        >
          <Switch
            id={ids.fingerprint}
            checked={mode === "fingerprint_only" || fingerprint}
            disabled={offline || mode === "fingerprint_only"}
            onCheckedChange={setFingerprint}
          />
        </SettingRow>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!path || pending}>
          <Play />
          Начать разбор
        </Button>
        <p className="text-small text-muted-foreground">
          Сначала только анализ: файлы не тронутся, пока вы не примените план.
        </p>
      </div>
    </form>
  )
}

interface TargetOptionProps {
  value: Target
  icon: LucideIcon
  title: string
  path: string | null
  disabled?: boolean
  action?: ReactNode
}

function TargetOption({ value, icon: Icon, title, path, disabled = false, action }: TargetOptionProps) {
  const id = useId()
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors duration-120 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/6",
        disabled && "opacity-60",
      )}
    >
      <RadioGroupItem id={id} value={value} disabled={disabled} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="flex items-center gap-2 font-medium">
          <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {title}
        </label>
        <p className="mt-0.5 truncate font-mono text-caption text-muted-foreground" title={path ?? undefined}>
          {path ?? "Папка не выбрана"}
        </p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Ход разбора**

**File:** `app/src/features/organize/RunProgress.tsx`

```tsx
import { ChevronRight, Circle, CircleCheck, LoaderCircle } from "lucide-react"
import type { Run } from "@/api/runs"
import { ProgressBar } from "@/components/common/ProgressBar"
import { Button } from "@/components/ui/button"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useRunClock } from "@/stores/runClock"
import { runStages, stageLabel } from "./runLabels"

interface RunProgressProps {
  run: Run
  canceling: boolean
  onCancel: () => void
}

/** Ход разбора: стадии, «N из M», оставшееся время, сколько групп готово, «Прервать». */
export function RunProgress({ run, canceling, onCancel }: RunProgressProps) {
  const eta = useRunClock((state) => state.clocks[run.id]?.eta ?? null)
  const stages = runStages(run.mode)
  const current = run.stage ? stages.indexOf(run.stage) : -1
  return (
    <section aria-label="Ход разбора" className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4">
      <ol className="flex flex-wrap items-center gap-2 text-small">
        {stages.map((stage, index) => {
          const state = index < current ? "done" : index === current ? "current" : "pending"
          return (
            <li
              key={stage}
              aria-current={state === "current" ? "step" : undefined}
              className={cn(
                "flex items-center gap-1.5",
                state === "pending" ? "text-muted-foreground" : "text-foreground",
                state === "current" && "font-medium",
              )}
            >
              {state === "done" ? (
                <CircleCheck className="size-4 text-success" strokeWidth={1.75} aria-hidden="true" />
              ) : state === "current" ? (
                <LoaderCircle
                  className="size-4 animate-spin text-primary motion-reduce:animate-none"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : (
                <Circle className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
              {stageLabel(stage)}
              {index < stages.length - 1 && (
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              )}
            </li>
          )
        })}
      </ol>
      <ProgressBar value={run.total ? run.current / run.total : 0} label={`${stageLabel(run.stage)}: ход`} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-muted-foreground">
        {run.total ? (
          <span className="tabular-nums">
            {run.current} из {run.total}
          </span>
        ) : (
          <span>Считаю файлы...</span>
        )}
        {eta !== null && <span className="tabular-nums">осталось ~{formatDuration(eta)}</span>}
        <span>Групп разобрано: {run.groups.length}</span>
        <Button size="sm" variant="outline" className="ml-auto" disabled={canceling} onClick={onCancel}>
          {canceling ? "Прерываю..." : "Прервать"}
        </Button>
      </div>
    </section>
  )
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add the folder run setup form and run progress with stages and time left" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: План разбора: карточки групп, решение в разборе, применение

**Files:**
- Create: `app/src/features/organize/RunGroupCard.tsx`, `app/src/features/organize/RunDecisionDialog.tsx`, `app/src/features/organize/RunPlan.tsx`
- Test: `app/src/features/organize/RunPlan.test.tsx`

**Interfaces:**
- Consumes: `Run`, `Plan`, `useResolveInRun`, `useApplyRun` (Task 1); `Group`, `Choice` (`@/api/organize`); `releaseCoverUrl`; подписи `groupStatus`, `GROUP_STATUS_ORDER`, `selectable`, `preselected`, `selectionTotals`, `groupMatches`, `relativeTo`, `prettyPath`, `fileName`, `tagFieldLabel`, `formatTagValue` (Task 1); `parseReleaseId` (`./labels`); `CandidateCard`, `MappingTable`, `ScoreBadge`, `toastWithUndo` (план 3d); `capitalize`, `countLabel`, `FILES`, `GROUPS`; shadcn `Checkbox`, `Dialog`, `AlertDialog`, `ToggleGroup`, `Input`, `Label`; фикстуры `makeRun`, `makeGroup`, `makePlan`, `makeTrackPlan`, `makeCandidate`, `makeSettings`.
- Produces:
  - `RunGroupCard({ group, root, selected, onToggle(selected), onDecide })`: статья с именем группы; флажок «Применить: <название>» у того, что можно применить; «Выбрать релиз» у спорной; кнопка «Показать файлы»/«Свернуть файлы» раскрывает пути и теги.
  - `RunDecisionDialog({ group | null, pending, onOpenChange, onChoose(choice) })`: кандидаты, сопоставление, «Или ссылка на релиз MusicBrainz», «Пропустить», «Выбрать «<альбом>»».
  - `RunPlan({ run, canApply })`: фильтр «Статус» (ToggleGroup, «Все» и статусы с числом), поиск «Поиск в плане», порции по 50 с «Показать ещё», панель «Применить выбранное (N файлов)» с подтверждением «Применить план?» и тостом с откатом. Выбор: отметка пользователя, иначе `preselected`.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/organize/RunPlan.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Run } from "@/api/runs"
import { mockApi } from "@/test/api"
import { makeCandidate, makeGroup, makePlan, makeRun, makeSettings, makeTrackPlan } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { RunPlan } from "./RunPlan"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

const twoFiles = [makeTrackPlan(), makeTrackPlan({ source: "C:\\Old\\Animals\\b.mp3", new_art: false })]
const GROUPS = [
  makeGroup({
    group_id: "a",
    status: "auto",
    title: "Pink Floyd - Animals",
    source_dir: "C:\\Old\\Animals",
    applicable: true,
    match: makeCandidate({ release_id: "r1", score: 0.93 }),
    plan: makePlan({ target_dir: "Pink Floyd\\Animals (1977)", tracks: twoFiles, files_moved: 2, tags_changed: 2 }),
  }),
  makeGroup({ group_id: "b", status: "ask", title: "Band - Doubt", applicable: false, plan: null }),
  makeGroup({
    group_id: "c",
    status: "unsorted",
    title: "Unknown - Tape",
    applicable: true,
    plan: makePlan({ target_dir: null, files_moved: 0, tags_changed: 0, tracks: [makeTrackPlan({ moves: false })] }),
  }),
]

function setup(run: Run, routes: Parameters<typeof mockApi>[0] = {}) {
  const api = mockApi(routes)
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.run(run.id), run)
  renderWithProviders(<RunPlan run={run} canApply />, client)
  return api
}

describe("RunPlan", () => {
  it("авто отмечены, итог считается, применение с подтверждением и тостом", async () => {
    const api = setup(makeRun({ state: "ready", groups: GROUPS }), {
      "POST /api/organize/runs/run1/apply": () => ({
        journal: "run-9.jsonl",
        applied: ["a"],
        missing: [],
        files_moved: 2,
        files_tagged: 2,
        covers_embedded: 1,
        cancelled: false,
      }),
    })
    expect(screen.getByRole("checkbox", { name: "Применить: Pink Floyd - Animals" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Применить: Unknown - Tape" })).not.toBeChecked()
    expect(screen.queryByRole("checkbox", { name: "Применить: Band - Doubt" })).not.toBeInTheDocument()
    expect(screen.getByText("Pink Floyd / Animals (1977)")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Применить выбранное (2 файла)" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(within(dialog).getByText(/Переедет файлов: 2/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Применить" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.path.endsWith("/apply"))?.body).toEqual({ group_ids: ["a"] }),
    )
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Применено: 1 группа, перемещено 2 файла",
        expect.objectContaining({ action: expect.objectContaining({ label: "Отменить" }) }),
      ),
    )
  })

  it("спорная группа решается в разборе и попадает в выбор", async () => {
    const run = makeRun({ state: "ready", groups: GROUPS })
    const api = setup(run, {
      "POST /api/organize/runs/run1/resolve": () =>
        makeGroup({ group_id: "b", status: "chosen", title: "Band - Doubt", applicable: true, plan: makePlan() }),
    })
    await userEvent.click(screen.getByRole("button", { name: "Выбрать релиз" }))
    await userEvent.click(await screen.findByRole("button", { name: "Выбрать «Album»" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.path.endsWith("/resolve"))?.body).toEqual({
        kind: "release",
        value: "r1",
        group_id: "b",
      }),
    )
  })

  it("фильтр по статусу и порции по 50", async () => {
    const many = Array.from({ length: 120 }, (_, index) =>
      makeGroup({ group_id: `g${index}`, status: "auto", title: `Group ${index}`, applicable: true, plan: makePlan() }),
    )
    setup(makeRun({ state: "ready", groups: [...many, GROUPS[2]] }))
    expect(screen.getAllByRole("article")).toHaveLength(50)
    await userEvent.click(screen.getByRole("button", { name: "Показать ещё" }))
    expect(screen.getAllByRole("article")).toHaveLength(100)
    await userEvent.click(screen.getByRole("radio", { name: "Не опознано: 1" }))
    expect(screen.getAllByRole("article")).toHaveLength(1)
    await userEvent.click(screen.getByRole("radio", { name: "Все: 121" }))
    await userEvent.type(screen.getByRole("searchbox", { name: "Поиск в плане" }), "Group 11")
    expect(screen.getAllByRole("article").map((card) => card.getAttribute("aria-label"))).toEqual([
      "Group 11",
      "Group 110",
      "Group 111",
      "Group 112",
      "Group 113",
      "Group 114",
      "Group 115",
      "Group 116",
      "Group 117",
      "Group 118",
      "Group 119",
    ])
  })

  it("раскрытая группа показывает новые пути, теги и обложку", async () => {
    setup(makeRun({ state: "ready", groups: GROUPS }))
    const card = screen.getByRole("article", { name: "Pink Floyd - Animals" })
    await userEvent.click(within(card).getByRole("button", { name: "Показать файлы" }))
    expect(within(card).getAllByText("Band\\Album (2001)\\01 - Song.mp3")).toHaveLength(2)
    expect(within(card).getAllByText(/Альбом: пусто/)).toHaveLength(2)
    expect(within(card).getByText("Новая обложка")).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run --maxWorkers 2 src/features/organize/RunPlan.test.tsx`
Expected: FAIL: не находится `./RunPlan`.

- [ ] **Step 3: Карточка группы и диалог решения**

**File:** `app/src/features/organize/RunGroupCard.tsx`

```tsx
import { ArrowRight, ChevronDown, CircleCheck, ImageIcon } from "lucide-react"
import { useState } from "react"
import { releaseCoverUrl } from "@/api/client"
import type { Group } from "@/api/organize"
import type { Plan } from "@/api/runs"
import { CoverArt } from "@/components/common/CoverArt"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { FILES, capitalize, countLabel } from "@/lib/format"
import { cn } from "@/lib/utils"
import { fileName, formatTagValue, groupStatus, prettyPath, relativeTo, selectable, tagFieldLabel } from "./runLabels"
import { ScoreBadge } from "./ScoreBadge"

interface RunGroupCardProps {
  group: Group
  /** Корень разбора: «было» показывается относительно него. */
  root: string
  selected: boolean
  onToggle: (selected: boolean) => void
  onDecide: () => void
}

/** Группа плана: обложка, было и станет, статус и скор, отметка; раскрывается до файлов и тегов. */
export function RunGroupCard({ group, root, selected, onToggle, onDecide }: RunGroupCardProps) {
  const [open, setOpen] = useState(false)
  const status = groupStatus(group.status)
  const match = group.match
  const plan = group.plan
  const cover = match?.release_id ? releaseCoverUrl(match.release_id, match.artist, match.title) : (plan?.cover_url ?? null)
  return (
    <article
      aria-label={group.title}
      className={cn(
        "rounded-xl border bg-card p-3 transition-colors duration-120",
        selected && selectable(group) ? "border-primary/50" : "border-border",
        group.applied && "opacity-75",
      )}
    >
      <div className="flex items-center gap-3">
        {selectable(group) ? (
          <Checkbox
            aria-label={`Применить: ${group.title}`}
            checked={selected}
            onCheckedChange={(value) => onToggle(value === true)}
          />
        ) : (
          <span className="size-4 shrink-0" aria-hidden="true" />
        )}
        <CoverArt src={cover} className="size-12" rounded="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{group.title}</p>
          <p className="flex min-w-0 items-center gap-1.5 text-small text-muted-foreground">
            <span className="truncate" title={group.source_dir}>
              {relativeTo(group.source_dir, root)}, {countLabel(group.files.length, FILES)}
            </span>
            {plan?.target_dir && (
              <>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">станет</span>
                <span className="truncate text-foreground">{prettyPath(plan.target_dir)}</span>
              </>
            )}
          </p>
          {group.reason && <p className="truncate text-caption text-muted-foreground">{capitalize(group.reason)}</p>}
        </div>
        {group.applied ? (
          <StatusBadge tone="success" icon={CircleCheck}>
            Применено
          </StatusBadge>
        ) : (
          <StatusBadge tone={status.tone} icon={status.icon}>
            {status.label}
          </StatusBadge>
        )}
        {match && <ScoreBadge score={match.score} breakdown={match.breakdown} />}
        {group.status === "ask" && !group.applied && (
          <Button size="sm" onClick={onDecide}>
            Выбрать релиз
          </Button>
        )}
        {plan && plan.tracks.length > 0 && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={open ? "Свернуть файлы" : "Показать файлы"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <ChevronDown className={cn("transition-transform duration-180", open && "rotate-180")} />
          </Button>
        )}
      </div>
      {open && plan && <PlanFiles plan={plan} />}
    </article>
  )
}

/** Файлы группы: старое имя, новый путь относительно библиотеки, изменённые теги, новая обложка. */
function PlanFiles({ plan }: { plan: Plan }) {
  return (
    <ul aria-label="Файлы группы" className="mt-3 grid grid-cols-1 gap-2 border-t border-border pt-3">
      {plan.tracks.map((track) => (
        <li key={track.source} className="grid grid-cols-1 gap-1 text-small">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-muted-foreground" title={track.source}>
              {fileName(track.source)}
            </span>
            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate font-mono text-caption" title={track.target}>
              {track.moves ? track.target_relative : "остаётся на месте"}
            </span>
            {track.new_art && (
              <StatusBadge tone="info" icon={ImageIcon}>
                Новая обложка
              </StatusBadge>
            )}
          </p>
          {track.changes.length > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-0.5 pl-1 text-caption text-muted-foreground">
              {track.changes.map((change) => (
                <li key={change.field}>
                  {tagFieldLabel(change.field)}: {formatTagValue(change.old)} {"->"}{" "}
                  <span className="text-foreground">{formatTagValue(change.new)}</span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}
```

**File:** `app/src/features/organize/RunDecisionDialog.tsx`

```tsx
import { LoaderCircle } from "lucide-react"
import { useState } from "react"
import type { Choice, Group } from "@/api/organize"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { CandidateCard } from "./CandidateCard"
import { parseReleaseId } from "./labels"
import { MappingTable } from "./MappingTable"

interface RunDecisionDialogProps {
  group: Group | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onChoose: (choice: Choice) => void
}

/** Выбор релиза для спорной группы разбора: выбор попадает в план, файлы меняются только при применении. */
export function RunDecisionDialog({ group, pending, onOpenChange, onChoose }: RunDecisionDialogProps) {
  return (
    <Dialog open={group !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{group?.title ?? "Спорная группа"}</DialogTitle>
          <DialogDescription>Выбор попадёт в план; файлы изменятся, только когда вы примените план.</DialogDescription>
        </DialogHeader>
        {group && <DecisionBody group={group} pending={pending} onChoose={onChoose} />}
      </DialogContent>
    </Dialog>
  )
}

function DecisionBody({ group, pending, onChoose }: { group: Group; pending: boolean; onChoose: (choice: Choice) => void }) {
  const [picked, setPicked] = useState(0)
  const [text, setText] = useState("")
  const candidates = group.alternatives.slice(0, 5)
  const chosen = candidates[picked] ?? null
  const releaseId = parseReleaseId(text)
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid max-h-[50vh] grid-cols-1 gap-2 overflow-y-auto pr-1">
        {candidates.map((candidate, index) => (
          <CandidateCard
            key={candidate.release_id}
            candidate={candidate}
            index={index}
            selected={index === picked}
            onSelect={() => setPicked(index)}
          />
        ))}
        {chosen && <MappingTable files={group.files} candidate={chosen} />}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (releaseId && !pending) onChoose({ kind: "musicbrainz", value: releaseId })
        }}
        className="flex items-end gap-2"
      >
        <div className="grid flex-1 grid-cols-1 gap-1.5">
          <Label htmlFor="run-release">Или ссылка на релиз MusicBrainz</Label>
          <Input
            id="run-release"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="https://musicbrainz.org/release/..."
            autoComplete="off"
            spellCheck={false}
            aria-invalid={text.trim() !== "" && releaseId === null}
          />
        </div>
        <Button type="submit" variant="outline" disabled={!releaseId || pending}>
          Указать
        </Button>
      </form>
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={() => onChoose({ kind: "skip" })}>
          Пропустить
        </Button>
        <Button
          disabled={!chosen || pending}
          onClick={() => {
            if (chosen) onChoose({ kind: "release", value: chosen.release_id })
          }}
        >
          {pending && <LoaderCircle className="animate-spin" />}
          Выбрать «{chosen?.title ?? "релиз"}»
        </Button>
      </DialogFooter>
    </div>
  )
}
```

- [ ] **Step 4: План с фильтрами, порциями и применением**

**File:** `app/src/features/organize/RunPlan.tsx`

```tsx
import { Check, Search } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import type { Choice, Group } from "@/api/organize"
import { type Run, useApplyRun, useResolveInRun } from "@/api/runs"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { FILES, GROUPS, countLabel } from "@/lib/format"
import { RunDecisionDialog } from "./RunDecisionDialog"
import { RunGroupCard } from "./RunGroupCard"
import { GROUP_STATUS_ORDER, groupMatches, groupStatus, preselected, selectable, selectionTotals } from "./runLabels"
import { toastWithUndo } from "./undo"

/** Порция карточек: у сотен групп список не тормозит. */
const PAGE = 50
const ALL = "all"
const SELECTED = "px-2.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

interface RunPlanProps {
  run: Run
  /** Применять можно, когда разбор закончился или прерван. */
  canApply: boolean
}

/** План разбора: сводка и фильтры, группы с отметками, панель «Применить выбранное». */
export function RunPlan({ run, canApply }: RunPlanProps) {
  const resolve = useResolveInRun(run.id)
  const apply = useApplyRun(run.id)
  const [status, setStatus] = useState<string>(ALL)
  const [search, setSearch] = useState("")
  const [limit, setLimit] = useState(PAGE)
  // Только то, что пользователь отметил или снял сам; остальное отмечено по статусу группы.
  const [marks, setMarks] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const [deciding, setDeciding] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)

  const isSelected = (group: Group) => selectable(group) && (marks.get(group.group_id) ?? preselected(group))
  const totals = selectionTotals(run.groups, isSelected)
  const visible = run.groups.filter((group) => groupMatches(group, status === ALL ? null : status, search))
  const counts = new Map<string, number>()
  for (const group of run.groups) counts.set(group.status, (counts.get(group.status) ?? 0) + 1)
  const decidingGroup = run.groups.find((group) => group.group_id === deciding) ?? null

  const mark = (groupId: string, on: boolean) => setMarks((current) => new Map(current).set(groupId, on))
  const choose = (choice: Choice) => {
    if (!deciding) return
    resolve.mutateAsync({ groupId: deciding, choice }).then(
      () => setDeciding(null),
      (error: unknown) => toast.error(message(error, "Не удалось применить выбор")),
    )
  }
  const confirm = () => {
    const ids = run.groups.filter(isSelected).map((group) => group.group_id)
    apply.mutateAsync(ids).then(
      (result) => {
        setConfirming(false)
        toastWithUndo(
          `Применено: ${countLabel(result.applied.length, GROUPS)}, перемещено ${countLabel(result.files_moved, FILES)}`,
          result.journal,
        )
        if (result.missing.length) {
          toast.warning(`Пропущено: ${countLabel(result.missing.length, GROUPS)}, файлов уже нет на месте`)
        }
        if (result.cancelled) toast.info("Применение прервано, остальное осталось как было")
      },
      (error: unknown) => toast.error(message(error, "Не удалось применить план")),
    )
  }

  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Статус"
          value={status}
          onValueChange={(value) => {
            if (!value) return
            setStatus(value)
            setLimit(PAGE)
          }}
        >
          <ToggleGroupItem value={ALL} aria-label={`Все: ${run.groups.length}`} className={SELECTED}>
            Все {run.groups.length}
          </ToggleGroupItem>
          {GROUP_STATUS_ORDER.filter((key) => counts.has(key)).map((key) => (
            <ToggleGroupItem
              key={key}
              value={key}
              aria-label={`${groupStatus(key).label}: ${counts.get(key)}`}
              className={SELECTED}
            >
              {groupStatus(key).label} {counts.get(key)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Поиск в плане"
            placeholder="Группа или папка"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setLimit(PAGE)
            }}
            className="pl-8"
          />
        </div>
      </div>

      {visible.length ? (
        <div className="grid grid-cols-1 gap-2">
          {visible.slice(0, limit).map((group) => (
            <RunGroupCard
              key={group.group_id}
              group={group}
              root={run.root}
              selected={isSelected(group)}
              onToggle={(on) => mark(group.group_id, on)}
              onDecide={() => setDeciding(group.group_id)}
            />
          ))}
          {visible.length > limit && (
            <Button variant="outline" className="justify-self-center" onClick={() => setLimit(limit + PAGE)}>
              Показать ещё
            </Button>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-border p-6 text-center text-small text-muted-foreground">
          {run.groups.length ? "Ничего не нашлось" : "Группы появятся по мере разбора"}
        </p>
      )}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-popover/95 p-2.5 shadow-lg backdrop-blur">
        <p className="text-small text-muted-foreground">
          {totals.groups
            ? `Выбрано: ${countLabel(totals.groups, GROUPS)}. Переедет файлов: ${totals.moved}, теги: ${totals.tagged}, обложки: ${totals.covers}`
            : "Ничего не выбрано"}
          {!canApply && ". Применить можно, когда разбор закончится"}
        </p>
        <Button
          className="ml-auto"
          disabled={!canApply || !totals.groups || apply.isPending}
          onClick={() => setConfirming(true)}
        >
          <Check />
          Применить выбранное ({countLabel(totals.files, FILES)})
        </Button>
      </div>

      <RunDecisionDialog
        group={decidingGroup}
        pending={resolve.isPending}
        onOpenChange={(open) => {
          if (!open) setDeciding(null)
        }}
        onChoose={choose}
      />
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Применить план?</AlertDialogTitle>
            <AlertDialogDescription>
              {`Групп: ${totals.groups}. Переедет файлов: ${totals.moved}, теги изменятся у ${totals.tagged}, обложки получат ${totals.covers}. Отменить можно из тоста или в журнале.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Не применять</AlertDialogCancel>
            <AlertDialogAction
              disabled={apply.isPending}
              onClick={(event) => {
                event.preventDefault()
                confirm()
              }}
            >
              Применить
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add the run plan with group cards, in-run decisions and confirmed apply" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Вкладка «Разбор папки»

**Files:**
- Create: `app/src/features/organize/FolderTab.tsx`
- Test: `app/src/features/organize/FolderTab.test.tsx`

**Interfaces:**
- Consumes: `useRuns`, `useRun`, `useStartRun`, `useCancelRun`, `useDisposeRun`, `Run` (Task 1); `useCurrentRun` (Task 1); `RunSetup`, `RunProgress` (Task 2); `RunPlan` (Task 3); `modeLabel`, `runStateLabel` (Task 1); `ErrorNotice`, `StatusBadge`, `Skeleton`, `Button`; `useDelayedFlag`; `formatRelative`, `countLabel`, `FILES`; фикстуры `makeRun`, `makeGroup`, `makePlan`, `makeSettings`.
- Produces: `FolderTab()`: без разбора настройка; открытый разбор (из стора или последний из бэкенда, если пользователь не начинал заново) с шапкой (папка, режим, состояние, «Новый разбор»), ходом во время анализа, ошибкой, предупреждениями, непрочитанными файлами и планом.

- [ ] **Step 1: Write the failing test**

**File:** `app/src/features/organize/FolderTab.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { upsertGroup } from "@/api/runs"
import type { Run } from "@/api/runs"
import { useCurrentRun } from "@/stores/currentRun"
import { mockApi } from "@/test/api"
import { makeGroup, makePlan, makeRun, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { FolderTab } from "./FolderTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

const initialRun = useCurrentRun.getState()
const AUTO = makeGroup({ group_id: "a", status: "auto", title: "Pink Floyd - Animals", applicable: true, plan: makePlan() })

function render(routes: Parameters<typeof mockApi>[0]) {
  const api = mockApi(routes)
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  renderWithProviders(<FolderTab />, client)
  return { api, client }
}

beforeEach(() => {
  useCurrentRun.setState(initialRun, true)
})

describe("FolderTab", () => {
  it("без разборов настройка; начатый разбор показывает ход, группы приходят по мере готовности", async () => {
    const { client } = render({
      "GET /api/organize/runs": () => [],
      "POST /api/organize/runs": () => makeRun({ id: "run1", root: "C:\\Music" }),
    })
    await userEvent.click(await screen.findByRole("button", { name: "Начать разбор" }))
    expect(await screen.findByRole("region", { name: "Ход разбора" })).toBeInTheDocument()
    expect(screen.getByText("Группы появятся по мере разбора")).toBeInTheDocument()
    client.setQueryData<Run>(keys.run("run1"), (run) => upsertGroup(run, AUTO))
    expect(await screen.findByRole("article", { name: "Pink Floyd - Animals" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeDisabled()
  })

  it("идущий разбор подхватывается из бэкенда", async () => {
    render({
      "GET /api/organize/runs": () => [makeRun({ id: "run7", state: "ready" })],
      "GET /api/organize/runs/run7": () => makeRun({ id: "run7", state: "ready", groups: [AUTO] }),
    })
    expect(await screen.findByRole("article", { name: "Pink Floyd - Animals" })).toBeInTheDocument()
    expect(screen.getByText("План готов")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeEnabled()
  })

  it("прерванный разбор можно применить; «Новый разбор» убирает его и открывает настройку", async () => {
    const { api } = render({
      "GET /api/organize/runs": () => [makeRun({ id: "run7", state: "canceled" })],
      "GET /api/organize/runs/run7": () => makeRun({ id: "run7", state: "canceled", groups: [AUTO] }),
      "DELETE /api/organize/runs/run7": () => undefined,
    })
    expect(await screen.findByText("Разбор прерван")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Новый разбор" }))
    expect(await screen.findByRole("button", { name: "Начать разбор" })).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.method === "DELETE" && call.path === "/api/organize/runs/run7")).toBe(true),
    )
  })

  it("разбор, которого больше нет, предлагает начать заново", async () => {
    useCurrentRun.setState({ runId: "gone", setup: false })
    render({
      "GET /api/organize/runs": () => [],
      "GET /api/organize/runs/gone": () => new Response(JSON.stringify({ detail: "разбор не найден" }), { status: 404 }),
    })
    expect(await screen.findByText("разбор не найден")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Новый разбор" }))
    expect(await screen.findByRole("button", { name: "Начать разбор" })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run --maxWorkers 2 src/features/organize/FolderTab.test.tsx`
Expected: FAIL: не находится `./FolderTab`.

- [ ] **Step 3: Вкладка**

**File:** `app/src/features/organize/FolderTab.tsx`

```tsx
import { CircleAlert, CircleCheck, LoaderCircle, Plus, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { type Run, useCancelRun, useDisposeRun, useRun, useRuns, useStartRun } from "@/api/runs"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { FILES, countLabel, formatRelative } from "@/lib/format"
import { useCurrentRun } from "@/stores/currentRun"
import { RunPlan } from "./RunPlan"
import { RunProgress } from "./RunProgress"
import { RunSetup } from "./RunSetup"
import { modeLabel, runStateLabel } from "./runLabels"

/** Вкладка «Разбор папки»: настройка, ход анализа и план выбранного разбора. */
export function FolderTab() {
  const runId = useCurrentRun((state) => state.runId)
  const setup = useCurrentRun((state) => state.setup)
  const open = useCurrentRun((state) => state.open)
  const startOver = useCurrentRun((state) => state.startOver)
  const runs = useRuns()
  const start = useStartRun()
  const cancel = useCancelRun()
  const dispose = useDisposeRun()
  // Открытый разбор, иначе последний из бэкенда: так разбор переживает переход между вкладками и перезагрузку.
  const activeId = runId ?? (setup ? null : (runs.data?.[0]?.id ?? null))
  const run = useRun(activeId)
  const waiting = (activeId === null && !setup && runs.isPending) || (activeId !== null && run.isPending)
  const slow = useDelayedFlag(waiting, 300)

  const restart = (current: string | null) => {
    if (current) dispose.mutate(current)
    startOver()
  }

  if (waiting) return slow ? <FolderSkeleton /> : null
  if (activeId === null) {
    return (
      <RunSetup
        pending={start.isPending}
        onStart={(settings) =>
          void start.mutateAsync(settings).then(
            (created) => open(created.id),
            (error: unknown) => toast.error(error instanceof Error ? error.message : "Не удалось начать разбор"),
          )
        }
      />
    )
  }
  if (run.isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4">
        <CircleAlert className="size-5 text-destructive" strokeWidth={1.75} aria-hidden="true" />
        <p className="flex-1 text-small">{run.error.message}</p>
        <Button variant="outline" onClick={() => restart(null)}>
          <Plus />
          Новый разбор
        </Button>
      </div>
    )
  }
  const data = run.data
  if (!data) return null
  const analyzing = data.state === "analyzing"
  const warnings = data.problems.filter((problem) => !problem.fatal)

  return (
    <div className="grid grid-cols-1 gap-4">
      <RunHeader run={data} onRestart={() => restart(data.id)} />
      {analyzing && <RunProgress run={data} canceling={cancel.isPending} onCancel={() => cancel.mutate(data.id)} />}
      {data.state === "failed" && (
        <p role="alert" className="flex items-center gap-2 rounded-xl bg-destructive/8 px-3 py-2 text-small">
          <CircleAlert className="size-4 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
          {data.error ?? "Разбор не удался"}
        </p>
      )}
      {warnings.length > 0 && (
        <ul aria-label="Предупреждения" className="grid grid-cols-1 gap-1">
          {warnings.map((problem) => (
            <li key={`${problem.code}:${problem.message}`} className="flex items-start gap-2 text-small text-muted-foreground">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
              {problem.message}
            </li>
          ))}
        </ul>
      )}
      {data.unreadable.length > 0 && (
        <details className="rounded-xl border border-border bg-card px-3 py-2 text-small">
          <summary className="cursor-pointer text-muted-foreground">
            Не прочитано: {countLabel(data.unreadable.length, FILES)}
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-0.5 font-mono text-caption text-muted-foreground">
            {data.unreadable.map((path) => (
              <li key={path} className="truncate" title={path}>
                {path}
              </li>
            ))}
          </ul>
        </details>
      )}
      {data.state !== "failed" && <RunPlan run={data} canApply={!analyzing} />}
    </div>
  )
}

function RunHeader({ run, onRestart }: { run: Run; onRestart: () => void }) {
  const tone = run.state === "ready" ? "success" : run.state === "failed" ? "destructive" : run.state === "canceled" ? "muted" : "primary"
  const icon = run.state === "ready" ? CircleCheck : run.state === "analyzing" ? LoaderCircle : CircleAlert
  return (
    <header className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-mono text-small" title={run.root}>
          {run.root}
        </p>
        <p className="text-caption text-muted-foreground">
          {modeLabel(run.mode)}, начат {formatRelative(run.created_at)}
        </p>
      </div>
      <StatusBadge tone={tone} icon={icon} spin={run.state === "analyzing"}>
        {runStateLabel(run.state)}
      </StatusBadge>
      <Button variant="outline" onClick={onRestart}>
        <Plus />
        Новый разбор
      </Button>
    </header>
  )
}

function FolderSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю разбор" className="grid grid-cols-1 gap-3">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-20 rounded-xl" />
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the folder run tab that keeps the open run across tabs and reloads" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 5: Вкладка «Журнал»

**Files:**
- Create: `app/src/features/organize/JournalTab.tsx`, `app/src/features/organize/JournalDetail.tsx`
- Modify: `app/src/features/organize/journalLabels.ts` (`undoSummary`)
- Test: `app/src/features/organize/JournalTab.test.tsx`, `app/src/features/organize/journalLabels.test.ts`

**Interfaces:**
- Consumes: `useJournals`, `useJournal`, `useUndoJournal`, `Journal`, `UndoCounts` (Task 1); `journalSource`, `operationLabel`, `journalCounts` (Task 1); `relativeTo` (Task 1); `EmptyState`, `ErrorNotice`, `StatusBadge`, shadcn `AlertDialog`, `Skeleton`, `Button`; `useDelayedFlag`; `formatRelative`; `useNavigation`; фикстура `makeJournal`.
- Produces:
  - `undoSummary(counts) -> string`: «Вернётся файлов: N, теги: N, обложки: N, папки: N.» и «Не получится: N.», если есть ошибки.
  - `JournalTab()`: список «Прогоны» (источник, название, дата, счётчики, «Применён» или «Отменён») и панель «Операции прогона» выбранного (по умолчанию первого).
  - `JournalDetail({ journal })`: счётчики, операции «Операции» (перемещения «старый путь -> новый путь» относительно библиотеки, прочие по пути), пометка об обрезанном списке, «Отменить прогон» (сухой прогон, затем подтверждение «Отменить прогон?» и выполнение) или «Отменён <когда>».

- [ ] **Step 1: Write the failing tests**

**Edit:** `app/src/features/organize/journalLabels.test.ts`:

1. Импорт заменить на:

```ts
import { journalCounts, journalSource, operationLabel, undoSummary } from "./journalLabels"
```

2. Перед последней закрывающей `})` файла добавить:

```ts

  it("итог сухого прогона отката", () => {
    expect(undoSummary({ moves: 3, tags: 3, covers: 1, dirs: 1, errors: 0 })).toBe(
      "Вернётся файлов: 3, теги: 3, обложки: 1, папки: 1.",
    )
    expect(undoSummary({ moves: 1, tags: 0, covers: 0, dirs: 0, errors: 2 })).toBe(
      "Вернётся файлов: 1, теги: 0, обложки: 0, папки: 0. Не получится: 2.",
    )
  })
```

**File:** `app/src/features/organize/JournalTab.test.tsx`

```tsx
import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeJournal } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { JournalTab } from "./JournalTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const initialNavigation = useNavigation.getState()
const JOURNALS = [
  makeJournal({ name: "run-2.jsonl", source: "decision", title: "Band - Album" }),
  makeJournal({ name: "run-1.jsonl", source: "download", title: "Song", undone_at: "2026-10-10T13:00:00" }),
]
const DETAIL = {
  journal: JOURNALS[0],
  entries: [
    { op: "move", src: "C:\\Music\\_inbox\\a.mp3", dst: "C:\\Music\\Band\\Album\\01 - a.mp3", path: null },
    { op: "tags", src: null, dst: null, path: "C:\\Music\\Band\\Album\\01 - a.mp3" },
  ],
  truncated: true,
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("JournalTab", () => {
  it("прогоны с источником и состоянием; операции выбранного; у отменённого отката нет", async () => {
    mockApi({
      "GET /api/organize/journals": () => JOURNALS,
      "GET /api/organize/journals/run-2.jsonl": () => DETAIL,
      "GET /api/organize/journals/run-1.jsonl": () => ({ journal: JOURNALS[1], entries: [], truncated: false }),
    })
    renderWithProviders(<JournalTab />)
    const list = await screen.findByRole("list", { name: "Прогоны" })
    expect(within(list).getByText("Решение")).toBeInTheDocument()
    expect(within(list).getByText("Применён")).toBeInTheDocument()
    expect(within(list).getByText("Отменён")).toBeInTheDocument()
    const operations = await screen.findByRole("list", { name: "Операции" })
    expect(within(operations).getByText("_inbox\\a.mp3 -> Band\\Album\\01 - a.mp3")).toBeInTheDocument()
    expect(within(operations).getByText("Теги")).toBeInTheDocument()
    expect(screen.getByText("Показаны первые 1000 операций")).toBeInTheDocument()
    await userEvent.click(within(list).getByRole("button", { name: /Song/ }))
    const panel = screen.getByRole("complementary", { name: "Операции прогона" })
    expect(await within(panel).findByText(/Отменён/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Отменить прогон" })).not.toBeInTheDocument()
  })

  it("откат: сначала счётчики сухого прогона, потом выполнение", async () => {
    const api = mockApi({
      "GET /api/organize/journals": () => JOURNALS,
      "GET /api/organize/journals/run-2.jsonl": () => DETAIL,
      "POST /api/organize/journals/run-2.jsonl/undo": () => ({ moves: 3, tags: 3, covers: 1, dirs: 1, errors: 0 }),
    })
    const undoBodies = () => api.calls.filter((call) => call.path.endsWith("/undo")).map((call) => call.body)
    renderWithProviders(<JournalTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Отменить прогон" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(within(dialog).getByText("Вернётся файлов: 3, теги: 3, обложки: 1, папки: 1.")).toBeInTheDocument()
    expect(undoBodies()).toEqual([{ dry_run: true }])
    await userEvent.click(within(dialog).getByRole("button", { name: "Отменить прогон" }))
    await vi.waitFor(() => expect(undoBodies()).toEqual([{ dry_run: true }, { dry_run: false }]))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Прогон отменён: файлы вернулись на места"))
  })

  it("пустой журнал ведёт к разбору папки", async () => {
    mockApi({ "GET /api/organize/journals": () => [] })
    renderWithProviders(<JournalTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Разобрать папку" }))
    expect(useNavigation.getState().tabs.organize).toBe("runs")
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run --maxWorkers 2 src/features/organize`
Expected: FAIL: нет `undoSummary`, не находится `./JournalTab`.

- [ ] **Step 3: Итог отката, вкладка и панель**

**Edit:** `app/src/features/organize/journalLabels.ts`:

1. Импорт заменить на:

```ts
import type { Journal, UndoCounts } from "@/api/runs"
```

2. В конец файла добавить:

```ts

/** Что вернёт откат: итог сухого прогона для подтверждения. */
export function undoSummary(counts: UndoCounts): string {
  const base = `Вернётся файлов: ${counts.moves}, теги: ${counts.tags}, обложки: ${counts.covers}, папки: ${counts.dirs}.`
  return counts.errors ? `${base} Не получится: ${counts.errors}.` : base
}
```

**File:** `app/src/features/organize/JournalDetail.tsx`

```tsx
import { Undo2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type Journal, type UndoCounts, useJournal, useUndoJournal } from "@/api/runs"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { formatRelative } from "@/lib/format"
import { journalCounts, journalSource, operationLabel, undoSummary } from "./journalLabels"
import { relativeTo } from "./runLabels"

const DATE_TIME = new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" })

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** Операции прогона и откат: сначала сухой прогон со счётчиками, потом выполнение. */
export function JournalDetail({ journal }: { journal: Journal }) {
  const detail = useJournal(journal.name)
  const undo = useUndoJournal()
  const [preview, setPreview] = useState<UndoCounts | null>(null)
  const counts = journalCounts(journal)
  const root = journal.root ?? ""

  const check = () =>
    undo
      .mutateAsync({ name: journal.name, dryRun: true })
      .then(setPreview, (error: unknown) => toast.error(message(error, "Не удалось проверить откат")))
  const confirm = () =>
    undo.mutateAsync({ name: journal.name, dryRun: false }).then(
      (result) => {
        setPreview(null)
        toast.success(
          result.errors ? `Прогон отменён, не получилось: ${result.errors}` : "Прогон отменён: файлы вернулись на места",
        )
      },
      (error: unknown) => toast.error(message(error, "Не удалось отменить прогон")),
    )

  return (
    <aside
      aria-label="Операции прогона"
      className="sticky top-0 grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4"
    >
      <header className="grid grid-cols-1 gap-1">
        <p className="text-caption font-medium text-muted-foreground">{journalSource(journal.source)}</p>
        <h2 className="truncate text-subtitle font-semibold">{journal.title ?? journal.name}</h2>
        <p className="text-caption text-muted-foreground" title={journal.name}>
          {DATE_TIME.format(new Date(journal.created_at))}
        </p>
      </header>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <Stat label="Перемещено" value={counts.moved} />
        <Stat label="Теги" value={counts.tagged} />
        <Stat label="Обложки" value={counts.covers} />
      </dl>
      {journal.undone_at ? (
        <p className="flex items-center gap-2 text-small text-muted-foreground">
          <Undo2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Отменён {formatRelative(journal.undone_at)}
        </p>
      ) : (
        <Button variant="outline" disabled={undo.isPending} onClick={() => void check()}>
          <Undo2 />
          Отменить прогон
        </Button>
      )}
      <section className="grid grid-cols-1 gap-2">
        <h3 className="text-small font-semibold">Операции</h3>
        {detail.isPending ? (
          <Skeleton className="h-24 rounded-lg" />
        ) : detail.isError ? (
          <ErrorNotice error={detail.error} onRetry={() => void detail.refetch()} />
        ) : (
          <>
            <ol aria-label="Операции" className="grid max-h-[50vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 text-caption">
              {detail.data.entries.map((entry, index) => (
                <li key={index} className="grid grid-cols-1 gap-0.5">
                  <span className="font-medium">{operationLabel(entry.op)}</span>
                  <span className="break-all font-mono text-muted-foreground">
                    {entry.op === "move"
                      ? `${relativeTo(entry.src ?? "", root)} -> ${relativeTo(entry.dst ?? "", root)}`
                      : relativeTo(entry.path ?? "", root)}
                  </span>
                </li>
              ))}
            </ol>
            {detail.data.truncated && (
              <p className="text-caption text-muted-foreground">Показаны первые 1000 операций</p>
            )}
          </>
        )}
      </section>
      <AlertDialog
        open={preview !== null}
        onOpenChange={(open) => {
          if (!open) setPreview(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отменить прогон?</AlertDialogTitle>
            <AlertDialogDescription>{preview ? undoSummary(preview) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Не отменять</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={undo.isPending}
              onClick={(event) => {
                event.preventDefault()
                void confirm()
              }}
            >
              Отменить прогон
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-muted/50 px-2 py-1.5">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-subtitle font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
```

**File:** `app/src/features/organize/JournalTab.tsx`

```tsx
import { CircleCheck, History, Undo2 } from "lucide-react"
import { useState } from "react"
import { type Journal, useJournals } from "@/api/runs"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { formatRelative } from "@/lib/format"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { JournalDetail } from "./JournalDetail"
import { journalCounts, journalSource } from "./journalLabels"

/** Вкладка «Журнал»: прогоны организации слева, операции выбранного и откат справа. */
export function JournalTab() {
  const journals = useJournals()
  const setTab = useNavigation((state) => state.setTab)
  const [selected, setSelected] = useState<string | null>(null)
  const slow = useDelayedFlag(journals.isPending, 300)

  if (journals.isPending) return slow ? <JournalSkeleton /> : null
  if (journals.isError) return <ErrorNotice error={journals.error} onRetry={() => void journals.refetch()} />
  const list = journals.data
  if (!list.length) {
    return (
      <EmptyState
        icon={History}
        title="Журнал пуст"
        description="Здесь появятся прогоны организации: после загрузок, решений, входящих и разбора папок"
        action={
          <Button variant="outline" onClick={() => setTab("organize", "runs")}>
            Разобрать папку
          </Button>
        }
      />
    )
  }
  const current = list.find((journal) => journal.name === selected) ?? list[0]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_400px] items-start gap-6">
      <ul aria-label="Прогоны" className="grid grid-cols-1 gap-1">
        {list.map((journal) => (
          <li key={journal.name}>
            <JournalRow
              journal={journal}
              selected={journal.name === current.name}
              onSelect={() => setSelected(journal.name)}
            />
          </li>
        ))}
      </ul>
      <JournalDetail key={current.name} journal={current} />
    </div>
  )
}

function JournalRow({ journal, selected, onSelect }: { journal: Journal; selected: boolean; onSelect: () => void }) {
  const counts = journalCounts(journal)
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        selected ? "bg-primary/10" : "hover:bg-accent",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-caption font-medium text-muted-foreground">{journalSource(journal.source)}</span>
          <span className="truncate font-medium">{journal.title ?? journal.name}</span>
        </p>
        <p className="truncate text-caption text-muted-foreground tabular-nums">
          {formatRelative(journal.created_at)}, перемещено {counts.moved}, теги {counts.tagged}, обложки {counts.covers}
        </p>
      </div>
      {journal.undone_at ? (
        <StatusBadge tone="muted" icon={Undo2}>
          Отменён
        </StatusBadge>
      ) : (
        <StatusBadge tone="success" icon={CircleCheck}>
          Применён
        </StatusBadge>
      )}
    </button>
  )
}

function JournalSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю журнал" className="grid grid-cols-[minmax(0,1fr)_400px] gap-6">
      <div className="grid grid-cols-1 gap-1">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-14 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Commit**

```bash
git add app/src
git commit -m "Add the organize journal with run operations and dry-run undo" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Четыре вкладки организации, палитра команд, проверка вживую

**Files:**
- Modify: `app/src/features/organize/OrganizePage.tsx` (целиком), `app/src/components/shell/CommandPalette.tsx` (две команды)
- Test: `app/src/features/organize/OrganizePage.test.tsx` (новый тест), `app/src/components/shell/CommandPalette.test.tsx` (новый тест)

**Interfaces:**
- Consumes: `FolderTab` (Task 4), `JournalTab` (Task 5), `useCurrentRun` (Task 1), прежние вкладки и `OrganizerStatus` (план 3d).
- Produces: вкладки «Требует решения», «Входящие», «Разбор папки» (`runs`), «Журнал» (`journal`); команды палитры «Разобрать папку» и «Журнал организации».

- [ ] **Step 1: Write the failing tests**

**Edit:** `app/src/features/organize/OrganizePage.test.tsx`:

1. Строку `import { useOrganizer } from "@/stores/organizer"` заменить на:

```tsx
import { useCurrentRun } from "@/stores/currentRun"
import { useOrganizer } from "@/stores/organizer"
```

2. Строку `import { mockApi } from "@/test/api"` оставить; строку `import { renderWithProviders } from "@/test/render"` заменить на:

```tsx
import { createTestClient, renderWithProviders } from "@/test/render"
```

3. Строку `import { makeDecision, makeGroup, makeInboxFile, makeSettings } from "@/test/fixtures"` оставить, после неё добавить:

```tsx
import { keys } from "@/api/queries"
```

4. После строки `const idleOrganizer = useOrganizer.getState()` добавить:

```tsx
const initialRun = useCurrentRun.getState()
```

5. В `beforeEach` добавить строку:

```tsx
  useCurrentRun.setState(initialRun, true)
```

6. Перед последней закрывающей `})` файла добавить:

```tsx

  it("разбор папки и журнал на своих вкладках", async () => {
    mockApi({
      "GET /api/organize/decisions": () => [],
      "GET /api/organize/inbox": () => [],
      "GET /api/organize/runs": () => [],
      "GET /api/organize/journals": () => [],
    })
    const client = createTestClient()
    client.setQueryData(keys.settings, makeSettings())
    renderWithProviders(<OrganizePage />, client)
    await userEvent.click(screen.getByRole("tab", { name: "Разбор папки" }))
    expect(await screen.findByRole("button", { name: "Начать разбор" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("tab", { name: "Журнал" }))
    expect(await screen.findByText("Журнал пуст")).toBeInTheDocument()
    expect(useNavigation.getState().tabs.organize).toBe("journal")
  })
```

**Edit:** `app/src/components/shell/CommandPalette.test.tsx`: перед последней закрывающей `})` файла добавить:

```tsx

  it("«Разобрать папку» открывает разбор", async () => {
    useNavigation.setState({ paletteOpen: true })
    renderWithProviders(<CommandPalette />)
    await userEvent.click(screen.getByRole("option", { name: "Разобрать папку" }))
    expect(useNavigation.getState()).toMatchObject({ section: "organize", tabs: { organize: "runs" } })
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run --maxWorkers 2 src/features/organize/OrganizePage.test.tsx src/components/shell/CommandPalette.test.tsx`
Expected: FAIL: нет вкладок «Разбор папки» и «Журнал», нет команды «Разобрать папку».

- [ ] **Step 3: Страница и палитра**

**File:** `app/src/features/organize/OrganizePage.tsx`

```tsx
import { useInbox } from "@/api/organize"
import { useDecisions } from "@/api/queries"
import { CountBadge } from "@/components/common/CountBadge"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useNavigation } from "@/stores/navigation"
import { DecisionsTab } from "./DecisionsTab"
import { FolderTab } from "./FolderTab"
import { InboxTab } from "./InboxTab"
import { JournalTab } from "./JournalTab"
import { OrganizerStatus } from "./OrganizerStatus"

/** Экран «Организация»: спорные релизы, входящие, разбор папок и журнал с откатом. */
export function OrganizePage() {
  const tab = useNavigation((state) => state.tabs.organize ?? "decisions")
  const setTab = useNavigation((state) => state.setTab)
  const decisions = useDecisions().data?.length ?? 0
  const inbox = useInbox().data?.length ?? 0
  return (
    <Page width="wide">
      <PageHeader
        title="Организация"
        description="Спорные релизы, входящие, разбор папок и журнал с откатом."
        actions={<OrganizerStatus />}
      />
      <Tabs value={tab} onValueChange={(value) => setTab("organize", value)}>
        <TabsList>
          <TabsTrigger value="decisions" className="gap-2 px-3">
            Требует решения
            {decisions > 0 && <CountBadge value={decisions} />}
          </TabsTrigger>
          <TabsTrigger value="inbox" className="gap-2 px-3">
            Входящие
            {inbox > 0 && <CountBadge value={inbox} className="bg-muted text-muted-foreground" />}
          </TabsTrigger>
          <TabsTrigger value="runs" className="px-3">
            Разбор папки
          </TabsTrigger>
          <TabsTrigger value="journal" className="px-3">
            Журнал
          </TabsTrigger>
        </TabsList>
        <TabsContent value="decisions" className="mt-4">
          <DecisionsTab />
        </TabsContent>
        <TabsContent value="inbox" className="mt-4">
          <InboxTab />
        </TabsContent>
        <TabsContent value="runs" className="mt-4">
          <FolderTab />
        </TabsContent>
        <TabsContent value="journal" className="mt-4">
          <JournalTab />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
```

**Edit:** `app/src/components/shell/CommandPalette.tsx`:

1. Импорт иконок заменить на:

```tsx
import { CircleHelp, FolderSearch, History, Inbox, Monitor, Moon, PanelLeft, Sun } from "lucide-react"
```

2. После команды «Входящие» (перед закрывающим `</CommandGroup>` группы «Организация») добавить:

```tsx
            <CommandItem value="Разобрать папку" onSelect={run(() => navigate("organize", "runs"))}>
              <FolderSearch strokeWidth={1.75} />
              Разобрать папку
            </CommandItem>
            <CommandItem value="Журнал организации" onSelect={run(() => navigate("organize", "journal"))}>
              <History strokeWidth={1.75} />
              Журнал организации
            </CommandItem>
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run --maxWorkers 2`
Expected: PASS, все тесты.
Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 5: Проверка против живого бэкенда**

Перезапустить `backend-dev` (новый маршрут), собрать интерфейс (`pnpm vite build --mode development --outDir ../.dev-data/ui`, `app-static`). Подготовить папку `.dev-data\Scratch` с копиями нескольких файлов из библиотеки или входящих под неаккуратными именами. Проверить:
- «Разбор папки»: «Другая папка» с `.dev-data\Scratch`, «Начать разбор», стадии и «N из M», группы появляются по ходу; план: сводка и фильтры, поиск, раскрытие группы (пути, теги, обложка), спорная группа через «Выбрать релиз», «Применить выбранное» с подтверждением и тостом; «Прервать» на большой папке (библиотека) оставляет разобранное; «Новый разбор» открывает настройку; переход на другую вкладку и обратно сохраняет разбор.
- «Журнал»: новый прогон «Разбор папки» сверху, операции, «Отменить прогон» со счётчиками сухого прогона, затем выполнение; прогон помечен «Отменён».
- Нет горизонтальной прокрутки, тёмная и светлая темы.
Найденные расхождения исправляются с тестом.

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add folder runs and the journal to the organize screen and palette" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- Бэкенд: `.venv\Scripts\python.exe -m pytest -q` (из `backend\`): зелёный.
- Фронтенд: `pnpm vitest run --maxWorkers 2`, `pnpm build`, `pnpm lint` (из `app\`): зелёные.
- Поиск длинного тире по изменённым файлам ничего не находит.
- Проверка против живого бэкенда (Task 6) пройдена.
