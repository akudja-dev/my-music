# План 3b: экран «Загрузка»

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** На экране «Загрузка» можно вставить одну или несколько ссылок (полем, Ctrl+V вне полей, перетаскиванием, подсказкой из буфера) или найти музыку в YouTube Music, YouTube и SoundCloud; превью трека показывает обложку с размытым фоном, прослушивание, правку тегов, прогноз «Как будет сохранено», главы и опции формата; превью плейлиста даёт выбрать треки, режим альбома и метаданные альбома; кнопка «Скачать» ставит задание в очередь. Мини-плеер в боковом меню играет превью и скачанное.

**Architecture:** Модуль `features/download`: стор `useDownload` (zustand) держит ввод и стек экранов (`home`, `search`, `preview`, `batch`), запросы идут через `api/downloads.ts` (react-query: превью кэшируется по ссылке, поиск по запросу и источнику, прогноз по телу запроса). Чистые помощники (`outcome.ts`, `selection.ts`, `tags.ts`, `prediction.ts`) покрыты модульными тестами, экраны проверяются интеграционными тестами с подменённым fetch (`mockApi`). Модуль `features/player`: стор `usePlayer`, единственный `<audio>` в `PlayerHost`, мини-плеер в подвале бокового меню, пробел управляет воспроизведением.

**Tech Stack:** React 19, TypeScript 6, @tanstack/react-query 5 (`useQuery`, `useQueries`, `useMutation`), @tanstack/react-virtual 3, zustand 5, shadcn/ui (Card, ToggleGroup, Select, Switch, Checkbox, Slider, Collapsible, Dialog, Badge, Skeleton), lucide-react, sonner, Vitest 5 + Testing Library.

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`, раздел 3 (ввод, превью трека, превью плейлиста, опции) и раздел 5 (экран «Загрузка», мини-плеер, клавиши, движение, доступность).

**Окружение:** план 3a выполнен (ветка `feature/app-shell` или влитая в `main`): оболочка, слой API, тема, клавиши. Команды из `app\`: `pnpm test`, `pnpm build`, `pnpm lint`. Бэкенд для проверки в браузере: конфигурации `backend-dev` и `app-dev` из `.claude/launch.json`.

## Global Constraints

- Поле принимает одну или несколько ссылок (по строке); больше 10 ссылок за раз не открывается, остальные отбрасываются с пояснением.
- Ctrl+V вне полей ввода открывает превью ссылки из буфера; перетаскивание ссылки в окно тоже. При фокусе окна, если в буфере ссылка, появляется подсказка «Вставить».
- Поиск: YouTube Music (песни, альбомы), YouTube, SoundCloud; клик по результату открывает превью.
- Превью трека: обложка 240 px с кнопкой воспроизведения, за шапкой сильно размытая обложка с низкой непрозрачностью, название, исполнитель, бейджи (источник, длительность, формат), полоса прослушивания; справа «Метаданные», «Как будет сохранено», «Главы», «Опции»; внизу закреплённая панель со сводкой и кнопкой «Скачать».
- Прогноз «Как будет сохранено» для одиночного трека считается сам, для альбома по кнопке «Проверить в MusicBrainz»; подписан как прогноз.
- Формат по умолчанию из пресета настроек (`download.preset_id`); встроенные пресеты «Оригинал», «MP3 320», «M4A для Apple»; свой пресет сохраняется.
- Сводка формата: «Opus 160 kbps, без перекодирования» или «MP3 320 kbps, перекодирование из Opus 160 kbps, качество не вырастет».
- Превью плейлиста: шапка (название, автор, число треков, общая длительность, тип), фильтр, «Выбрать всё», «Снять всё», режим «Как альбом» или «Отдельные треки», виртуализированный список, уже скачанное помечено и не отмечено, панель «Скачать N из M».
- Скелетоны вместо спиннеров для загрузки дольше 300 мс; ошибки с понятным текстом и действием (cookies, прокси, инструменты, обновить yt-dlp, повторить).
- Каскад списков 25 мс, не больше 10 элементов; при `prefers-reduced-motion` только фейды.
- Пробел играет и ставит на паузу превью, если фокус не в поле ввода и не на кнопке.
- Тексты по-русски, без длинного тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Ссылка из буфера ведёт на приватное или удалённое видео: превью показывает ошибку бэкенда с действием, приложение не застревает в скелетоне. Тест: `ProbeView` с ошибкой 422 (Task 4).
2. Плейлист на 500 треков, половина уже скачана, часть недоступна: список не тормозит (виртуализация), счётчик «Скачать N из M» считает только доступные, фильтр и «Снять всё» не трогают скрытые фильтром треки. Тесты: `selection.ts` (Task 1), `PlaylistPreview` (Task 5).
3. Пользователь правит теги, затем меняет формат: в задание уходят только изменённые поля, пустые поля не затирают теги источника, прогноз пересчитывается с задержкой, а не на каждую букву. Тесты: `tags.ts` (Task 1), `TrackPreview` (Task 4).
4. Вставили в поле пять ссылок, одна из них битая: остальные скачиваются, битая показывает свою ошибку и не блокирует кнопку. Тест: `BatchPreview` (Task 5).
5. Пробел нажат, когда фокус на кнопке «Скачать» или в поле: кнопка нажимается, текст печатается, плеер не реагирует. Тест: `useGlobalHotkeys` (Task 2).

---

### Task 1: Данные загрузки и доменные помощники

**Files:**
- Modify: `app/src/api/queries.ts` (ключи `presets`, `history`), `app/src/app/useEventSync.ts` (история после завершения задания), `app/src/test/fixtures.ts` (фикстуры загрузок), `app/src/lib/url.ts` (`displayUrl`)
- Create: `app/src/api/downloads.ts`, `app/src/features/download/outcome.ts`, `app/src/features/download/selection.ts`, `app/src/features/download/tags.ts`, `app/src/features/download/prediction.ts`, `app/src/test/api.ts`
- Test: `app/src/features/download/outcome.test.ts`, `app/src/features/download/selection.test.ts`, `app/src/features/download/tags.test.ts`, `app/src/features/download/prediction.test.ts`, `app/src/app/useEventSync.test.tsx` (новый случай), `app/src/lib/url.test.ts` (новый случай)

**Interfaces:**
- Consumes (план 3a): `api`, `call`, `ApiError` из `@/api/client`; `keys`, `useBackendReady`, `useSettings` из `@/api/queries`; `Schema`, `Job` из `@/api/types`; `upsertJob`, `patchJobItem`, `removeJob` из `@/api/cache`; `useConnection`; фикстуры `makeJob`, `makeItem`, `makeDecision`.
- Produces:
  - `api/downloads.ts`: типы `ProbeResult`, `Entry`, `FormatInfo`, `Chapter`, `TagGuess`, `SearchResult`, `SearchItem`, `SearchSource`, `Prediction`, `Candidate`, `PredictedTrack`, `Preset`, `DownloadOptions`, `HistoryItem`, `JobMode = "album" | "tracks"`, `CreateJobBody`, `PredictBody`, `TagPatch`; `probeQuery(url, enabled)`, `useProbe(url)`, `useSearch(query, source)`, `usePrediction(body | null)`, `useCreateJob()`, `usePresets()`, `useCreatePreset()`, `useRecentHistory(limit?)`.
  - `keys.presets = ["presets"]`, `keys.history = ["history"]`; событие `job` с состоянием `done` или `partial` перечитывает историю.
  - `outcome.ts`: `codecOf(format) -> { codec, label }`, `streamLabel(format | null)`, `bestFormat(formats)`, `describeOutcome(options, source) -> { text, reencode }`, `downloadSteps(outcomeText, autoOrganize, extra?) -> string[]`.
  - `selection.ts`: `defaultSelection(entries)`, `selectable(entries)`, `filterEntries(entries, query)`, `setVisible(selection, visible, checked)`, `toggleEntry(selection, id)`, `totalDuration(entries)`.
  - `tags.ts`: `type EditableTags`, `toEditable(tags)`, `parseYear(text)`, `parsePositive(text)`, `tagPatch(original, edited) -> TagPatch | null`; `type AlbumFields`, `albumFields(probe)`, `albumPatch(original, edited) -> TagPatch | null`.
  - `prediction.ts`: `predictionStatus(status) -> { label, tone, description }`, `candidateLine(candidate)`.
  - `lib/url.ts`: `displayUrl(url)`.
  - Тестовые помощники: `mockApi(routes) -> { calls, fetchMock }` из `@/test/api`; фикстуры `makeEntry`, `makeFormat`, `makeProbe`, `makeSettings`, `PRESETS`, `makeCandidate`, `makePrediction`, `makeSearchItem`, `makeHistoryItem`.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/download/outcome.test.ts`

```ts
import { describe, expect, it } from "vitest"
import type { DownloadOptions } from "@/api/downloads"
import { makeFormat } from "@/test/fixtures"
import { bestFormat, codecOf, describeOutcome, downloadSteps, streamLabel } from "./outcome"

function options(format: DownloadOptions["format"], mp3Quality: DownloadOptions["mp3_quality"] = "320"): DownloadOptions {
  return { format, mp3_quality: mp3Quality, sponsorblock: true, split_chapters: false }
}

describe("codecOf и streamLabel", () => {
  it("распознаёт кодеки yt-dlp", () => {
    expect(codecOf(makeFormat({ acodec: "opus" })).label).toBe("Opus")
    expect(codecOf(makeFormat({ acodec: "mp4a.40.2" })).label).toBe("AAC")
    expect(codecOf(makeFormat({ acodec: null, ext: "webm" })).label).toBe("WEBM")
  })
  it("битрейт округляется, без потока подпись общая", () => {
    expect(streamLabel(makeFormat({ abr: 129.48 }))).toBe("Opus 129 kbps")
    expect(streamLabel(null)).toBe("исходного потока")
  })
  it("лучший поток первый в списке бэкенда", () => {
    expect(bestFormat([makeFormat({ format_id: "251" }), makeFormat({ format_id: "140" })])?.format_id).toBe("251")
    expect(bestFormat([])).toBeNull()
  })
})

describe("describeOutcome", () => {
  const opus = makeFormat()

  it("оригинал без перекодирования", () => {
    expect(describeOutcome(options("original"), opus)).toEqual({
      text: "Opus 160 kbps, без перекодирования",
      reencode: false,
    })
  })
  it("оригинал без сведений о потоках", () => {
    expect(describeOutcome(options("original"), null).text).toBe("Лучший аудиопоток без перекодирования")
  })
  it("MP3 из Opus предупреждает о качестве", () => {
    expect(describeOutcome(options("mp3"), opus)).toEqual({
      text: "MP3 320 kbps, перекодирование из Opus 160 kbps, качество не вырастет",
      reencode: true,
    })
  })
  it("MP3 V0", () => {
    expect(describeOutcome(options("mp3", "v0"), opus).text).toBe(
      "MP3 V0, перекодирование из Opus 160 kbps, качество не вырастет",
    )
  })
  it("родной AAC в M4A не перекодируется", () => {
    const aac = makeFormat({ acodec: "mp4a.40.2", abr: 128, ext: "m4a" })
    expect(describeOutcome(options("m4a"), aac).text).toBe("AAC 128 kbps, без перекодирования")
  })
  it("Opus из AAC", () => {
    const aac = makeFormat({ acodec: "mp4a.40.2", abr: 128 })
    expect(describeOutcome(options("opus"), aac).text).toBe(
      "Opus 160 kbps, перекодирование из AAC 128 kbps, качество не вырастет",
    )
  })
  it("FLAC", () => {
    expect(describeOutcome(options("flac"), opus).text).toBe(
      "FLAC без потерь, перекодирование из Opus 160 kbps, качество не вырастет",
    )
  })
})

describe("downloadSteps", () => {
  it("с автоорганизацией и дополнительным шагом", () => {
    expect(downloadSteps("Opus 160 kbps, без перекодирования", true, ["разбивка на 5 треков по главам"])).toEqual([
      "Opus 160 kbps, без перекодирования",
      "разбивка на 5 треков по главам",
      "Входящие",
      "автоорганизация",
    ])
  })
  it("без автоорганизации файл остаётся во входящих", () => {
    expect(downloadSteps("MP3 320 kbps", false)).toEqual(["MP3 320 kbps", "Входящие"])
  })
})
```

**File:** `app/src/features/download/selection.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeEntry } from "@/test/fixtures"
import { defaultSelection, filterEntries, selectable, setVisible, toggleEntry, totalDuration } from "./selection"

describe("defaultSelection и selectable", () => {
  it("отмечает доступное и ещё не скачанное", () => {
    const entries = [
      makeEntry({ id: "a" }),
      makeEntry({ id: "b", already_downloaded: true }),
      makeEntry({ id: "c", available: false }),
    ]
    expect([...defaultSelection(entries)]).toEqual(["a"])
    expect(selectable(entries).map((entry) => entry.id)).toEqual(["a", "b"])
  })
})

describe("filterEntries", () => {
  const entries = [
    makeEntry({ id: "a", title: "Intro" }),
    makeEntry({ id: "b", title: "Ёлка", tags: { ...makeEntry().tags, artist: "Группа" } }),
  ]
  it("по названию без учёта регистра", () => {
    expect(filterEntries(entries, "INTRO").map((entry) => entry.id)).toEqual(["a"])
  })
  it("по исполнителю", () => {
    expect(filterEntries(entries, "группа").map((entry) => entry.id)).toEqual(["b"])
  })
  it("пустой фильтр возвращает всё", () => {
    expect(filterEntries(entries, "  ")).toHaveLength(2)
  })
})

describe("setVisible и toggleEntry", () => {
  const entries = [makeEntry({ id: "a" }), makeEntry({ id: "b" }), makeEntry({ id: "c", available: false })]

  it("снимает только видимые и не трогает скрытые фильтром", () => {
    expect([...setVisible(new Set(["a", "b", "x"]), entries.slice(0, 1), false)].sort()).toEqual(["b", "x"])
  })
  it("недоступные не отмечаются", () => {
    expect([...setVisible(new Set(), entries, true)].sort()).toEqual(["a", "b"])
  })
  it("переключает один трек", () => {
    expect([...toggleEntry(new Set(["a"]), "a")]).toEqual([])
    expect([...toggleEntry(new Set<string>(), "a")]).toEqual(["a"])
  })
})

describe("totalDuration", () => {
  it("суммирует известные длительности", () => {
    expect(totalDuration([makeEntry({ duration: 100 }), makeEntry({ id: "b", duration: null })])).toBe(100)
  })
})
```

**File:** `app/src/features/download/tags.test.ts`

```ts
import { describe, expect, it } from "vitest"
import type { TagGuess } from "@/api/downloads"
import { makeProbe } from "@/test/fixtures"
import { albumFields, albumPatch, parsePositive, parseYear, tagPatch, toEditable } from "./tags"

const original: TagGuess = {
  title: "Song",
  artist: "Band",
  album: null,
  albumartist: null,
  year: 2001,
  tracknumber: null,
  tracktotal: null,
  discnumber: null,
}

describe("toEditable", () => {
  it("пустые поля становятся пустыми строками", () => {
    expect(toEditable(original)).toEqual({ title: "Song", artist: "Band", album: "", year: "2001", tracknumber: "" })
  })
})

describe("tagPatch", () => {
  it("без изменений ничего не отправляется", () => {
    expect(tagPatch(original, toEditable(original))).toBeNull()
  })
  it("только изменённые поля, с обрезкой пробелов", () => {
    expect(tagPatch(original, { ...toEditable(original), title: "  Song (Live) ", album: "Album" })).toEqual({
      title: "Song (Live)",
      album: "Album",
    })
  })
  it("стёртое поле не затирает тег источника", () => {
    expect(tagPatch(original, { ...toEditable(original), artist: "   " })).toBeNull()
  })
  it("год и номер трека числами, мусор игнорируется", () => {
    expect(tagPatch(original, { ...toEditable(original), year: "1999", tracknumber: "3" })).toEqual({
      year: 1999,
      tracknumber: 3,
    })
    expect(tagPatch(original, { ...toEditable(original), year: "99", tracknumber: "abc" })).toBeNull()
  })
})

describe("parseYear и parsePositive", () => {
  it.each([
    ["2001", 2001],
    [" 1987 ", 1987],
    ["99", null],
    ["3000", null],
    ["", null],
  ])("год %s", (text, year) => expect(parseYear(text)).toBe(year))
  it.each([
    ["7", 7],
    ["0", null],
    ["1000", null],
    ["2a", null],
  ])("номер %s", (text, number) => expect(parsePositive(text)).toBe(number))
})

describe("albumFields и albumPatch", () => {
  const probe = makeProbe({
    kind: "playlist",
    is_album: true,
    album: { ...original, title: null, album: "LP", albumartist: "Band", year: 1999 },
  })
  it("поля альбома из пробы", () => {
    expect(albumFields(probe)).toEqual({ album: "LP", albumartist: "Band", year: "1999" })
  })
  it("в задание уходят только изменения", () => {
    expect(albumPatch(probe.album, albumFields(probe))).toBeNull()
    expect(albumPatch(probe.album, { album: "LP (Deluxe)", albumartist: "Band", year: "1999" })).toEqual({
      album: "LP (Deluxe)",
    })
  })
  it("альбом без данных из источника берёт название плейлиста", () => {
    expect(albumFields(makeProbe({ kind: "playlist", title: "Mix", album: null }))).toEqual({
      album: "Mix",
      albumartist: "",
      year: "",
    })
  })
})
```

**File:** `app/src/features/download/prediction.test.ts`

```ts
import { describe, expect, it } from "vitest"
import { makeCandidate } from "@/test/fixtures"
import { candidateLine, predictionStatus } from "./prediction"

describe("predictionStatus", () => {
  it.each([
    ["auto", "Надёжное совпадение", "success"],
    ["ask", "Спорное совпадение", "warning"],
    ["unsorted", "Не опознано", "muted"],
    ["что-то новое", "Не опознано", "muted"],
  ])("%s", (status, label, tone) => {
    expect(predictionStatus(status)).toMatchObject({ label, tone })
  })
})

describe("candidateLine", () => {
  it("исполнитель, альбом, год и страна", () => {
    expect(candidateLine(makeCandidate())).toBe("Band · Album · 2001 · GB")
  })
  it("год оригинала, если отличается", () => {
    expect(candidateLine(makeCandidate({ year: 2011, original_year: 1977, country: null }))).toBe(
      "Band · Album · 2011 (оригинал 1977)",
    )
  })
})
```

В `app/src/lib/url.test.ts` добавить в конец:

```ts
describe("displayUrl", () => {
  it("без схемы и www", () => {
    expect(displayUrl("https://www.youtube.com/watch?v=abc")).toBe("youtube.com/watch?v=abc")
    expect(displayUrl("не ссылка")).toBe("не ссылка")
  })
})
```

и `displayUrl` в импорт из `./url`.

В `app/src/app/useEventSync.test.tsx` добавить в `describe("useEventSync")`:

```tsx
  it("завершённое задание перечитывает историю", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./outcome`, `./selection`, `./tags`, `./prediction`, экспорт `displayUrl`, фикстуры `makeFormat` и прочие; тест истории падает на отсутствующем `keys.history` (TypeScript) или на ожидании вызова.

- [ ] **Step 3: Слой данных и тестовые помощники**

**File:** `app/src/api/queries.ts`

```ts
import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useConnection } from "@/stores/connection"
import { api, call } from "./client"
import type { Settings } from "./types"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: 0 },
  },
})

/** Ключи кэша. Списки заданий: все и только активные. */
export const keys = {
  health: ["health"] as const,
  settings: ["settings"] as const,
  jobs: ["jobs", "all"] as const,
  activeJobs: ["jobs", "active"] as const,
  decisions: ["decisions"] as const,
  presets: ["presets"] as const,
  history: ["history"] as const,
}

export type DeepPartial<T> = T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T
export type SettingsPatch = DeepPartial<Settings>

/** Запросы ждут, пока оболочка сообщит адрес бэкенда. */
export function useBackendReady(): boolean {
  return useConnection((state) => state.endpoint !== null)
}

export function useHealth() {
  const ready = useBackendReady()
  return useQuery({ queryKey: keys.health, queryFn: () => call(() => api().GET("/api/health")), enabled: ready })
}

/** Настройки держатся свежими событием settings, поэтому сами не устаревают. */
export function useSettings() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.settings,
    queryFn: () => call(() => api().GET("/api/settings")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useUpdateSettings() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (patch: SettingsPatch) => call(() => api().PUT("/api/settings", { body: patch })),
    onSuccess: (settings) => client.setQueryData(keys.settings, settings),
  })
}

export function useActiveJobs() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.activeJobs,
    queryFn: () => call(() => api().GET("/api/jobs", { params: { query: { active: true } } })),
    enabled: ready,
  })
}

export function useDecisions() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.decisions,
    queryFn: () => call(() => api().GET("/api/organize/decisions")),
    enabled: ready,
  })
}
```

**File:** `app/src/api/downloads.ts`

```ts
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, call } from "./client"
import { keys, useBackendReady } from "./queries"
import type { components } from "./schema"
import type { Schema } from "./types"

export type ProbeResult = Schema<"ProbeResult">
export type Entry = Schema<"Entry">
export type FormatInfo = Schema<"FormatInfo">
export type Chapter = Schema<"Chapter">
export type TagGuess = Schema<"TagGuess">
export type SearchResult = Schema<"SearchResult">
export type SearchItem = Schema<"SearchItem">
export type SearchSource = SearchItem["source"]
export type Prediction = Schema<"PredictionDTO">
export type Candidate = Schema<"CandidateDTO">
export type PredictedTrack = Schema<"PredictedTrackDTO">
export type Preset = Schema<"Preset">
export type DownloadOptions = Schema<"DownloadOptions">
export type HistoryItem = Schema<"HistoryItem">
export type JobMode = "album" | "tracks"
export type CreateJobBody = components["schemas"]["CreateJobRequest"]
export type PredictBody = components["schemas"]["PredictRequest"]
export type TagPatch = components["schemas"]["TagGuess"]

/** Бэкенд держит превью 30 минут; здесь чуть меньше, чтобы не ссылаться на устаревшее. */
const PROBE_TTL = 25 * 60 * 1000

export function probeQuery(url: string, enabled: boolean) {
  return queryOptions({
    queryKey: ["probe", url] as const,
    queryFn: () => call(() => api().POST("/api/probe", { body: { url } })),
    enabled,
    staleTime: PROBE_TTL,
    gcTime: PROBE_TTL,
    retry: false,
  })
}

export function useProbe(url: string) {
  const ready = useBackendReady()
  return useQuery(probeQuery(url, ready))
}

export function useSearch(query: string, source: SearchSource) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: ["search", source, query] as const,
    queryFn: () => call(() => api().POST("/api/search", { body: { query, source } })),
    enabled: ready && query.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })
}

/** Прогноз «Как будет сохранено»; body null значит, что прогноз ещё не нужен. */
export function usePrediction(body: PredictBody | null) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: ["predict", body] as const,
    queryFn: () => call(() => api().POST("/api/predict", { body: body as PredictBody })),
    enabled: ready && body !== null,
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
}

export function useCreateJob() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateJobBody) => call(() => api().POST("/api/jobs", { body })),
    onSuccess: () => void client.invalidateQueries({ queryKey: ["jobs"] }),
  })
}

export function usePresets() {
  const ready = useBackendReady()
  return useQuery({
    queryKey: keys.presets,
    queryFn: () => call(() => api().GET("/api/presets")),
    enabled: ready,
    staleTime: Number.POSITIVE_INFINITY,
  })
}

export function useCreatePreset() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; options: DownloadOptions }) => call(() => api().POST("/api/presets", { body })),
    onSuccess: () => void client.invalidateQueries({ queryKey: keys.presets }),
  })
}

export function useRecentHistory(limit = 6) {
  const ready = useBackendReady()
  return useQuery({
    queryKey: [...keys.history, "recent", limit] as const,
    queryFn: () => call(() => api().GET("/api/history", { params: { query: { limit } } })),
    enabled: ready,
  })
}
```

**File:** `app/src/test/api.ts`

```ts
import { vi } from "vitest"
import { configureApi } from "@/api/client"
import { useConnection } from "@/stores/connection"

export interface ApiCall {
  method: string
  path: string
  body: unknown
}

type Handler = (request: { body: unknown; url: URL }) => unknown

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } })
}

/**
 * Подменённый бэкенд для интеграционных тестов: маршруты вида "POST /api/jobs",
 * обработчик возвращает тело ответа или готовый Response. Все запросы
 * записываются в calls. Адрес сразу виден хукам: useConnection.endpoint задан.
 */
export function mockApi(routes: Record<string, Handler>) {
  const calls: ApiCall[] = []
  const fetchMock = vi.fn(async (request: Request) => {
    const url = new URL(request.url)
    const text = await request.text()
    const body = text ? (JSON.parse(text) as unknown) : undefined
    calls.push({ method: request.method, path: url.pathname, body })
    const handler = routes[`${request.method} ${url.pathname}`]
    if (!handler) return json(404, { detail: `нет обработчика ${request.method} ${url.pathname}` })
    const result = await handler({ body, url })
    if (result instanceof Response) return result
    if (result === undefined) return new Response(null, { status: 204 })
    return json(200, result)
  })
  const endpoint = { url: "http://api.test", token: "t" }
  configureApi(endpoint, fetchMock)
  useConnection.setState({ endpoint })
  return { calls, fetchMock, reply: json }
}
```

**File:** `app/src/test/fixtures.ts`

```ts
import type {
  Candidate,
  Entry,
  FormatInfo,
  HistoryItem,
  Prediction,
  Preset,
  ProbeResult,
  SearchItem,
} from "@/api/downloads"
import type { DecisionSummary, Job, JobItem, Settings } from "@/api/types"

export function makeItem(overrides: Partial<JobItem> = {}): JobItem {
  return {
    id: "i1",
    job_id: "j1",
    idx: 0,
    url: "https://youtu.be/x",
    extractor: "Youtube",
    video_id: "x",
    title: "Song",
    tags: {
      title: "Song",
      artist: "Band",
      album: null,
      albumartist: null,
      year: null,
      tracknumber: null,
      tracktotal: null,
      discnumber: null,
    },
    cover_url: null,
    duration: 200,
    state: "queued",
    stage: null,
    progress: 0,
    downloaded_bytes: null,
    total_bytes: null,
    speed: null,
    eta: null,
    file_path: null,
    final_path: null,
    organize_note: null,
    error: null,
    updated_at: "2026-10-10T12:00:00",
    ...overrides,
  }
}

export function makeJob(overrides: Partial<Job> = {}): Job {
  const items = overrides.items ?? [makeItem()]
  return {
    id: "j1",
    created_at: "2026-10-10T12:00:00",
    updated_at: "2026-10-10T12:00:00",
    source_url: "https://youtu.be/x",
    title: "Song",
    subtitle: "Band",
    thumbnail: null,
    kind: "single",
    mode: "tracks",
    options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    album: null,
    folder: "",
    state: "queued",
    organize_state: null,
    organize_summary: null,
    journal: null,
    items,
    progress: 0,
    counts: { total: items.length, done: 0, failed: 0, active: 0, queued: items.length },
    ...overrides,
  }
}

export function makeDecision(overrides: Partial<DecisionSummary> = {}): DecisionSummary {
  return {
    group_id: "g1",
    job_id: "j1",
    title: "Band - Album",
    files: ["C:\\Music\\_inbox\\a.opus"],
    created_at: "2026-10-10T12:00:00",
    thumbnail: null,
    ...overrides,
  }
}

export function makeEntry(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "e1",
    url: "https://www.youtube.com/watch?v=e1",
    extractor: "youtube",
    title: "Band - Song (Official Video)",
    duration: 215,
    thumbnail: "https://i.ytimg.com/vi/e1/hqdefault.jpg",
    cover_url: null,
    uploader: "Band",
    index: null,
    tags: {
      title: "Song",
      artist: "Band",
      album: null,
      albumartist: null,
      year: null,
      tracknumber: null,
      tracktotal: null,
      discnumber: null,
    },
    already_downloaded: false,
    available: true,
    ...overrides,
  }
}

export function makeFormat(overrides: Partial<FormatInfo> = {}): FormatInfo {
  return {
    format_id: "251",
    ext: "webm",
    acodec: "opus",
    abr: 160,
    asr: 48000,
    filesize: 3_500_000,
    protocol: "https",
    ...overrides,
  }
}

export function makeProbe(overrides: Partial<ProbeResult> = {}): ProbeResult {
  const entries = overrides.entries ?? [makeEntry()]
  return {
    probe_id: "p1",
    kind: "single",
    source_url: "https://www.youtube.com/watch?v=e1",
    extractor: "youtube",
    title: "Band - Song (Official Video)",
    uploader: "Band",
    thumbnail: "https://i.ytimg.com/vi/e1/hqdefault.jpg",
    cover_url: null,
    is_album: false,
    album: null,
    entries,
    formats: [makeFormat()],
    chapters: [],
    duration_total: 215,
    playlist_url: null,
    ...overrides,
  }
}

export function makeSettings(overrides: Partial<Settings> = {}): Settings {
  return {
    onboarded: true,
    library: {
      root: "C:\\Music",
      inbox_name: "_inbox",
      album_dir: "{albumartist}/{album} ({year})",
      compilation_dir: "Various Artists/{album} ({year})",
      track_file: "{track:02d} - {title}",
      multidisc_file: "{disc}-{track:02d} - {title}",
      loose_dir: "{albumartist}/Singles",
      loose_file: "{artist} - {title}",
    },
    download: {
      preset_id: "original",
      concurrency: 3,
      sponsorblock: true,
      cookies_browser: null,
      cookies_file: null,
      proxy: null,
      rate_limit: null,
    },
    organize: {
      auto_organize: true,
      auto_accept: 0.85,
      ask_below: 0.55,
      embed_covers: true,
      save_cover_file: true,
      artist_image: true,
      cover_min_size: 500,
      cover_max_size: 1200,
      use_lastfm: true,
      use_fingerprint: true,
      contact_email: "",
    },
    tools: {
      ffmpeg_path: null,
      js_runtime: null,
      js_runtime_path: null,
      fpcalc_path: null,
      ytdlp_channel: "stable",
      ytdlp_last_check: null,
    },
    appearance: { theme: "system", accent: "brand", sidebar_collapsed: false },
    ...overrides,
  }
}

export const PRESETS: Preset[] = [
  {
    id: "original",
    name: "Оригинал",
    options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    builtin: true,
  },
  {
    id: "mp3-320",
    name: "MP3 320",
    options: { format: "mp3", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    builtin: true,
  },
  {
    id: "m4a",
    name: "M4A для Apple",
    options: { format: "m4a", mp3_quality: "320", sponsorblock: true, split_chapters: false },
    builtin: true,
  },
]

export function makeCandidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    release_id: "r1",
    title: "Album",
    artist: "Band",
    date: "2001-05-01",
    year: 2001,
    original_year: null,
    country: "GB",
    status: "Official",
    albumtype: "album",
    label: null,
    catalognumber: null,
    track_count: 10,
    disc_count: 1,
    score: 0.93,
    breakdown: {},
    cover_url: null,
    musicbrainz_url: "https://musicbrainz.org/release/r1",
    tracks: [],
    mapping: [],
    ...overrides,
  }
}

export function makePrediction(overrides: Partial<Prediction> = {}): Prediction {
  return {
    status: "auto",
    match: makeCandidate(),
    alternatives: [],
    cover_url: null,
    tracks: [
      {
        entry_id: "e1",
        target_relative: "Band\\Album (2001)\\01 - Song.opus",
        title: "Song",
        artist: "Band",
        album: "Album",
        albumartist: "Band",
        year: 2001,
        tracknumber: 1,
      },
    ],
    ...overrides,
  }
}

export function makeSearchItem(overrides: Partial<SearchItem> = {}): SearchItem {
  return {
    kind: "song",
    url: "https://music.youtube.com/watch?v=s1",
    title: "Song",
    artist: "Band",
    album: "Album",
    year: 2001,
    duration: 215,
    thumbnail: null,
    source: "ytmusic_songs",
    ...overrides,
  }
}

export function makeHistoryItem(overrides: Partial<HistoryItem> = {}): HistoryItem {
  return {
    item_id: "i1",
    job_id: "j1",
    title: "Song",
    artist: "Band",
    album: "Album",
    source_url: "https://youtu.be/x",
    path: "C:\\Music\\Band\\Album (2001)\\01 - Song.opus",
    downloaded_at: "2026-10-10T12:00:00",
    exists: true,
    ...overrides,
  }
}
```

- [ ] **Step 4: Доменные помощники, история, адрес для показа**

**File:** `app/src/features/download/outcome.ts`

```ts
import type { DownloadOptions, FormatInfo } from "@/api/downloads"

type Codec = "opus" | "aac" | "mp3" | "flac" | "vorbis" | "other"

const CODECS: readonly (readonly [RegExp, Codec, string])[] = [
  [/^opus/i, "opus", "Opus"],
  [/^(mp4a|aac)/i, "aac", "AAC"],
  [/^mp3/i, "mp3", "MP3"],
  [/^flac/i, "flac", "FLAC"],
  [/^vorbis/i, "vorbis", "Vorbis"],
]

/** Кодек потока yt-dlp: "opus", "mp4a.40.2" и так далее. */
export function codecOf(format: Pick<FormatInfo, "acodec" | "ext"> | null): { codec: Codec; label: string } {
  const raw = format?.acodec ?? ""
  for (const [pattern, codec, label] of CODECS) {
    if (pattern.test(raw)) return { codec, label }
  }
  return { codec: "other", label: format?.ext ? format.ext.toUpperCase() : "аудио" }
}

/** «Opus 160 kbps»; без сведений о потоке общая подпись. */
export function streamLabel(format: FormatInfo | null): string {
  if (!format) return "исходного потока"
  const { label } = codecOf(format)
  return format.abr ? `${label} ${Math.round(format.abr)} kbps` : label
}

/** Бэкенд отдаёт аудиопотоки лучшими вперёд. */
export function bestFormat(formats: readonly FormatInfo[]): FormatInfo | null {
  return formats[0] ?? null
}

const TARGETS: Record<Exclude<DownloadOptions["format"], "original">, { codec: Codec; label: (options: DownloadOptions) => string }> =
  {
    mp3: { codec: "mp3", label: (options) => (options.mp3_quality === "v0" ? "MP3 V0" : "MP3 320 kbps") },
    m4a: { codec: "aac", label: () => "AAC 256 kbps" },
    opus: { codec: "opus", label: () => "Opus 160 kbps" },
    flac: { codec: "flac", label: () => "FLAC без потерь" },
  }

export interface Outcome {
  text: string
  reencode: boolean
}

/** Что станет с аудио: «Opus 160 kbps, без перекодирования» или перекодирование с предупреждением. */
export function describeOutcome(options: DownloadOptions, source: FormatInfo | null): Outcome {
  if (options.format === "original") {
    return {
      text: source ? `${streamLabel(source)}, без перекодирования` : "Лучший аудиопоток без перекодирования",
      reencode: false,
    }
  }
  const target = TARGETS[options.format]
  if (source && codecOf(source).codec === target.codec) {
    return { text: `${streamLabel(source)}, без перекодирования`, reencode: false }
  }
  return {
    text: `${target.label(options)}, перекодирование из ${streamLabel(source)}, качество не вырастет`,
    reencode: true,
  }
}

/** Шаги для панели «Скачать»: формат, обработка, входящие, автоорганизация. */
export function downloadSteps(outcomeText: string, autoOrganize: boolean, extra: readonly string[] = []): string[] {
  return [outcomeText, ...extra, "Входящие", ...(autoOrganize ? ["автоорганизация"] : [])]
}
```

**File:** `app/src/features/download/selection.ts`

```ts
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
```

**File:** `app/src/features/download/tags.ts`

```ts
import type { ProbeResult, TagGuess, TagPatch } from "@/api/downloads"

export interface EditableTags {
  title: string
  artist: string
  album: string
  year: string
  tracknumber: string
}

export function toEditable(tags: TagGuess): EditableTags {
  return {
    title: tags.title ?? "",
    artist: tags.artist ?? "",
    album: tags.album ?? "",
    year: tags.year ? String(tags.year) : "",
    tracknumber: tags.tracknumber ? String(tags.tracknumber) : "",
  }
}

/** Год 1000-2100 или null. */
export function parseYear(text: string): number | null {
  const value = text.trim()
  if (!/^\d{4}$/.test(value)) return null
  const year = Number(value)
  return year >= 1000 && year <= 2100 ? year : null
}

/** Номер трека 1-999 или null. */
export function parsePositive(text: string): number | null {
  const value = text.trim()
  if (!/^\d{1,3}$/.test(value)) return null
  const number = Number(value)
  return number > 0 ? number : null
}

function changedText(original: string | null, edited: string): string | null {
  const value = edited.trim()
  return value && value !== (original ?? "") ? value : null
}

/**
 * Только изменённые непустые поля: бэкенд накладывает их поверх тегов из
 * источника, поэтому стёртое поле оставляет тег как был.
 */
export function tagPatch(original: TagGuess, edited: EditableTags): TagPatch | null {
  const patch: TagPatch = {}
  const title = changedText(original.title, edited.title)
  const artist = changedText(original.artist, edited.artist)
  const album = changedText(original.album, edited.album)
  const year = parseYear(edited.year)
  const tracknumber = parsePositive(edited.tracknumber)
  if (title) patch.title = title
  if (artist) patch.artist = artist
  if (album) patch.album = album
  if (year !== null && year !== original.year) patch.year = year
  if (tracknumber !== null && tracknumber !== original.tracknumber) patch.tracknumber = tracknumber
  return Object.keys(patch).length ? patch : null
}

export interface AlbumFields {
  album: string
  albumartist: string
  year: string
}

/** Поля альбома для режима «Как альбом»: из метаданных источника или название плейлиста. */
export function albumFields(probe: ProbeResult): AlbumFields {
  return {
    album: probe.album?.album ?? probe.title,
    albumartist: probe.album?.albumartist ?? probe.album?.artist ?? "",
    year: probe.album?.year ? String(probe.album.year) : "",
  }
}

export function albumPatch(original: TagGuess | null, edited: AlbumFields): TagPatch | null {
  const patch: TagPatch = {}
  const album = changedText(original?.album ?? null, edited.album)
  const albumartist = changedText(original?.albumartist ?? original?.artist ?? null, edited.albumartist)
  const year = parseYear(edited.year)
  if (album) patch.album = album
  if (albumartist) patch.albumartist = albumartist
  if (year !== null && year !== (original?.year ?? null)) patch.year = year
  return Object.keys(patch).length ? patch : null
}
```

**File:** `app/src/features/download/prediction.ts`

```ts
import type { Candidate } from "@/api/downloads"

export type PredictionTone = "success" | "warning" | "muted"

/** Статус прогноза music-tidy: auto, ask, unsorted. */
export function predictionStatus(status: string): { label: string; tone: PredictionTone; description: string } {
  if (status === "auto") {
    return { label: "Надёжное совпадение", tone: "success", description: "Файл сразу ляжет в библиотеку" }
  }
  if (status === "ask") {
    return { label: "Спорное совпадение", tone: "warning", description: "После загрузки попросим выбрать релиз" }
  }
  return {
    label: "Не опознано",
    tone: "muted",
    description: "Файл останется во «Входящих» с аккуратным именем",
  }
}

/** «Band · Album · 2001 · GB», год оригинала в скобках, если отличается. */
export function candidateLine(candidate: Candidate): string {
  const year =
    candidate.year && candidate.original_year && candidate.original_year !== candidate.year
      ? `${candidate.year} (оригинал ${candidate.original_year})`
      : candidate.year
        ? String(candidate.year)
        : null
  return [candidate.artist, candidate.title, year, candidate.country].filter(Boolean).join(" · ")
}
```

В `app/src/lib/url.ts` добавить в конец:

```ts
/** Ссылка для показа: без схемы и www. */
export function displayUrl(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.host.replace(/^www\./, "")}${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`
  } catch {
    return url
  }
}
```

В `app/src/app/useEventSync.ts` обработчик события `job` дополняется перечитыванием истории:

```ts
      socket.on("job", (job) => {
        client.setQueryData<Job[]>(keys.jobs, (list) => upsertJob(list, job))
        client.setQueryData<Job[]>(keys.activeJobs, (list) => upsertJob(list, job, true))
        if (job.state === "done" || job.state === "partial") void client.invalidateQueries({ queryKey: keys.history })
      }),
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.

Run: `pnpm build`
Expected: без ошибок типов (фикстуры совпадают со схемой).

- [ ] **Step 6: Commit**

```bash
git add app/src
git commit -m "Add download data layer, format outcome, selection and tag helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Плеер превью и мини-плеер

**Files:**
- Create: `app/src/features/player/store.ts`, `app/src/features/player/PlayerHost.tsx`, `app/src/features/player/usePlayback.ts`, `app/src/features/player/PlayButton.tsx`, `app/src/features/player/PlayerProgress.tsx`, `app/src/features/player/MiniPlayer.tsx`, `app/src/components/common/CoverArt.tsx`
- Modify: `app/src/hooks/useHotkeys.ts` (обработчик может вернуть `false`), `app/src/app/useGlobalHotkeys.ts` (пробел), `app/src/components/shell/AppShell.tsx` (мини-плеер в подвале меню), `app/src/app/App.tsx` (`PlayerHost`), `app/src/test/setup.ts` (заглушки медиа)
- Test: `app/src/features/player/store.test.ts`, `app/src/features/player/PlayerHost.test.tsx`, `app/src/features/player/MiniPlayer.test.tsx`, `app/src/app/useGlobalHotkeys.test.tsx`, `app/src/hooks/useHotkeys.test.tsx` (новый случай)

**Interfaces:**
- Consumes: `useHotkeys`, `isEditableTarget` (план 3a); `useNavigation`; `ProgressBar`, `Button`, `Tooltip`, `Slider`; `formatDuration`.
- Produces:
  - `usePlayer` (zustand): `track: PlayerTrack | null`, `playing`, `position`, `duration`, `seekTo: number | null`; `play(track)` (тот же `id` продолжает с места), `toggle()`, `pause()`, `stop()`, `seek(seconds)`, `report(patch)`; `interface PlayerTrack { id; src; title; subtitle?; cover? }`.
  - `PlayerHost`: единственный `<audio>` приложения.
  - `usePlayback(track | null) -> { isCurrent, isPlaying, toggle }`; `PlayButton({ track, size?: "sm" | "md" | "lg", className? })`; `PlayerProgress({ trackId, className? })`; `MiniPlayer`.
  - `CoverArt({ src?, alt?, className?, rounded?: "md" | "lg" | "xl" })`: обложка с запасной иконкой.
  - `useHotkeys`: обработчик, вернувший `false`, не перехватывает клавишу (браузер обрабатывает её сам).
  - `isInteractiveTarget(target)` в `@/app/useGlobalHotkeys`; пробел переключает воспроизведение, если трек загружен и фокус не на интерактивном элементе.

- [ ] **Step 1: Write the failing tests**

В `app/src/test/setup.ts` после заглушки `scrollIntoView` добавить (импорт `vi` в строку `import { afterEach } from "vitest"`):

```ts
// jsdom не воспроизводит медиа: play и pause заглушки, currentTime просто хранится.
Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: vi.fn(() => Promise.resolve()) })
Object.defineProperty(HTMLMediaElement.prototype, "pause", { configurable: true, value: vi.fn() })
Object.defineProperty(HTMLMediaElement.prototype, "load", { configurable: true, value: vi.fn() })
const mediaTimes = new WeakMap<HTMLMediaElement, number>()
Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
  configurable: true,
  get(this: HTMLMediaElement) {
    return mediaTimes.get(this) ?? 0
  },
  set(this: HTMLMediaElement, value: number) {
    mediaTimes.set(this, value)
  },
})
```

**File:** `app/src/features/player/store.test.ts`

```ts
import { beforeEach, describe, expect, it } from "vitest"
import { type PlayerTrack, usePlayer } from "./store"

const track = (id: string): PlayerTrack => ({ id, src: `http://api.test/${id}`, title: `Song ${id}` })

beforeEach(() => {
  usePlayer.getState().stop()
})

describe("usePlayer", () => {
  it("тот же трек продолжает с места, другой начинается сначала", () => {
    const player = usePlayer.getState()
    player.play(track("a"))
    player.report({ position: 30, playing: false })
    player.play(track("a"))
    expect(usePlayer.getState()).toMatchObject({ playing: true, position: 30 })
    player.play(track("b"))
    expect(usePlayer.getState()).toMatchObject({ track: { id: "b" }, playing: true, position: 0 })
  })

  it("toggle без трека ничего не делает", () => {
    usePlayer.getState().toggle()
    expect(usePlayer.getState().playing).toBe(false)
  })

  it("перемотка ставит команду хосту, stop всё очищает", () => {
    usePlayer.getState().play(track("a"))
    usePlayer.getState().seek(-5)
    expect(usePlayer.getState()).toMatchObject({ seekTo: 0, position: 0 })
    usePlayer.getState().seek(42)
    expect(usePlayer.getState().seekTo).toBe(42)
    usePlayer.getState().stop()
    expect(usePlayer.getState()).toMatchObject({ track: null, playing: false, seekTo: null })
  })
})
```

**File:** `app/src/features/player/PlayerHost.test.tsx`

```tsx
import { act, render } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { PlayerHost } from "./PlayerHost"
import { usePlayer } from "./store"

beforeEach(() => {
  usePlayer.getState().stop()
})

describe("PlayerHost", () => {
  it("ставит источник, играет и ставит на паузу", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().play({ id: "t1", src: "http://api.test/a.mp3", title: "Song" }))
    expect(audio.getAttribute("src")).toBe("http://api.test/a.mp3")
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalled()
    act(() => usePlayer.getState().pause())
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
  })

  it("выполняет перемотку и сбрасывает команду", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().play({ id: "t1", src: "http://api.test/a.mp3", title: "Song" }))
    act(() => usePlayer.getState().seek(42))
    expect(audio.currentTime).toBe(42)
    expect(usePlayer.getState().seekTo).toBeNull()
  })

  it("сообщает позицию и длительность", () => {
    const { container } = render(<PlayerHost />)
    const audio = container.querySelector("audio") as HTMLAudioElement
    act(() => usePlayer.getState().play({ id: "t1", src: "http://api.test/a.mp3", title: "Song" }))
    audio.currentTime = 12
    act(() => {
      audio.dispatchEvent(new Event("timeupdate"))
    })
    expect(usePlayer.getState().position).toBe(12)
  })
})
```

**File:** `app/src/features/player/MiniPlayer.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { MiniPlayer } from "./MiniPlayer"
import { usePlayer } from "./store"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  usePlayer.getState().stop()
  useNavigation.setState(initialNavigation, true)
})

describe("MiniPlayer", () => {
  it("без трека ничего не показывает", () => {
    const { container } = renderWithProviders(<MiniPlayer />)
    expect(container).toBeEmptyDOMElement()
  })

  it("показывает трек и управляет воспроизведением", async () => {
    usePlayer.getState().play({ id: "t", src: "x", title: "Song", subtitle: "Band" })
    renderWithProviders(<MiniPlayer />)
    expect(screen.getByText("Song")).toBeInTheDocument()
    expect(screen.getByText("Band")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Пауза" }))
    expect(usePlayer.getState().playing).toBe(false)
    await userEvent.click(screen.getByRole("button", { name: "Закрыть плеер" }))
    expect(usePlayer.getState().track).toBeNull()
  })

  it("в свёрнутом меню остаётся одна кнопка", async () => {
    useNavigation.setState({ sidebarCollapsed: true })
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    renderWithProviders(<MiniPlayer />)
    expect(screen.queryByText("Song")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Пауза: Song" }))
    expect(usePlayer.getState().playing).toBe(false)
  })
})
```

**File:** `app/src/app/useGlobalHotkeys.test.tsx`

```tsx
import { createEvent, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { usePlayer } from "@/features/player/store"
import { useNavigation } from "@/stores/navigation"
import { useGlobalHotkeys } from "./useGlobalHotkeys"

const initialNavigation = useNavigation.getState()

function Harness() {
  useGlobalHotkeys()
  return <button type="button">Скачать</button>
}

beforeEach(() => {
  usePlayer.getState().stop()
  useNavigation.setState(initialNavigation, true)
})

describe("useGlobalHotkeys", () => {
  it("пробел ставит превью на паузу и снова играет", () => {
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    render(<Harness />)
    fireEvent.keyDown(document.body, { code: "Space", key: " " })
    expect(usePlayer.getState().playing).toBe(false)
    fireEvent.keyDown(document.body, { code: "Space", key: " " })
    expect(usePlayer.getState().playing).toBe(true)
  })

  it("пробел на кнопке нажимает кнопку, а не плеер", () => {
    usePlayer.getState().play({ id: "t", src: "x", title: "Song" })
    render(<Harness />)
    const button = screen.getByRole("button", { name: "Скачать" })
    const event = createEvent.keyDown(button, { code: "Space", key: " " })
    fireEvent(button, event)
    expect(usePlayer.getState().playing).toBe(true)
    expect(event.defaultPrevented).toBe(false)
  })

  it("без трека пробел не перехватывается", () => {
    render(<Harness />)
    const event = createEvent.keyDown(document.body, { code: "Space", key: " " })
    fireEvent(document.body, event)
    expect(event.defaultPrevented).toBe(false)
  })

  it("Ctrl+2 открывает очередь", () => {
    render(<Harness />)
    fireEvent.keyDown(document.body, { code: "Digit2", key: "2", ctrlKey: true })
    expect(useNavigation.getState().section).toBe("queue")
  })
})
```

В `app/src/hooks/useHotkeys.test.tsx` добавить в `describe("useHotkeys")`:

```tsx
  it("обработчик, вернувший false, отдаёт клавишу браузеру", () => {
    function Declining() {
      useHotkeys({ KeyS: () => false })
      return null
    }
    render(<Declining />)
    const event = createEvent.keyDown(document.body, { code: "KeyS", key: "s" })
    fireEvent(document.body, event)
    expect(event.defaultPrevented).toBe(false)
  })
```

и `createEvent` в импорт из `@testing-library/react`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./store`, `./PlayerHost`, `./MiniPlayer` в `features/player`; тест `useHotkeys` с `false` падает (`defaultPrevented` true); пробел в `useGlobalHotkeys` не обрабатывается.

- [ ] **Step 3: Стор и хост плеера**

**File:** `app/src/features/player/store.ts`

```ts
import { create } from "zustand"

export interface PlayerTrack {
  id: string
  src: string
  title: string
  subtitle?: string | null
  cover?: string | null
}

interface PlayerState {
  track: PlayerTrack | null
  playing: boolean
  position: number
  duration: number
  /** Команда хосту: перемотать на секунду; хост сбрасывает её после выполнения. */
  seekTo: number | null
  play: (track: PlayerTrack) => void
  toggle: () => void
  pause: () => void
  stop: () => void
  seek: (seconds: number) => void
  report: (patch: Partial<Pick<PlayerState, "playing" | "position" | "duration" | "seekTo">>) => void
}

/** Состояние прослушивания: одно на приложение, звук в PlayerHost. */
export const usePlayer = create<PlayerState>()((set, get) => ({
  track: null,
  playing: false,
  position: 0,
  duration: 0,
  seekTo: null,
  play: (track) => {
    if (get().track?.id === track.id) set({ playing: true })
    else set({ track, playing: true, position: 0, duration: 0, seekTo: null })
  },
  toggle: () => {
    if (get().track) set((state) => ({ playing: !state.playing }))
  },
  pause: () => set({ playing: false }),
  stop: () => set({ track: null, playing: false, position: 0, duration: 0, seekTo: null }),
  seek: (seconds) => {
    const target = Math.max(0, seconds)
    set({ seekTo: target, position: target })
  },
  report: (patch) => set(patch),
}))
```

**File:** `app/src/features/player/PlayerHost.tsx`

```tsx
import { useEffect, useRef } from "react"
import { toast } from "sonner"
import { usePlayer } from "./store"

/** Единственный <audio> приложения: выполняет команды стора и сообщает ему позицию. */
export function PlayerHost() {
  const audio = useRef<HTMLAudioElement>(null)
  const track = usePlayer((state) => state.track)
  const playing = usePlayer((state) => state.playing)
  const seekTo = usePlayer((state) => state.seekTo)

  useEffect(() => {
    const element = audio.current
    if (!element) return
    if (!track) {
      element.pause()
      element.removeAttribute("src")
      delete element.dataset.trackId
      element.load()
      return
    }
    if (element.dataset.trackId !== track.id) {
      element.dataset.trackId = track.id
      element.src = track.src
    }
  }, [track])

  useEffect(() => {
    const element = audio.current
    if (!element || !track) return
    if (playing) {
      void Promise.resolve(element.play()).catch(() => usePlayer.getState().report({ playing: false }))
    } else {
      element.pause()
    }
  }, [playing, track])

  useEffect(() => {
    const element = audio.current
    if (!element || seekTo === null) return
    element.currentTime = seekTo
    usePlayer.getState().report({ seekTo: null })
  }, [seekTo])

  return (
    <audio
      ref={audio}
      preload="metadata"
      className="hidden"
      onTimeUpdate={(event) => usePlayer.getState().report({ position: event.currentTarget.currentTime })}
      onDurationChange={(event) => {
        const value = event.currentTarget.duration
        usePlayer.getState().report({ duration: Number.isFinite(value) ? value : 0 })
      }}
      onEnded={() => usePlayer.getState().report({ playing: false, position: 0 })}
      onError={() => {
        if (!usePlayer.getState().track) return
        toast.error("Не удалось воспроизвести: превью устарело или сервис недоступен")
        usePlayer.getState().report({ playing: false })
      }}
    />
  )
}
```

**File:** `app/src/features/player/usePlayback.ts`

```ts
import { type PlayerTrack, usePlayer } from "./store"

/** Прослушивание конкретного трека: играет ли он сейчас и переключатель. */
export function usePlayback(track: PlayerTrack | null) {
  const currentId = usePlayer((state) => state.track?.id ?? null)
  const playing = usePlayer((state) => state.playing)
  const isCurrent = track !== null && currentId === track.id
  const toggle = () => {
    if (!track) return
    const player = usePlayer.getState()
    if (isCurrent) player.toggle()
    else player.play(track)
  }
  return { isCurrent, isPlaying: isCurrent && playing, toggle }
}
```

- [ ] **Step 4: Кнопки, обложка, мини-плеер**

**File:** `app/src/components/common/CoverArt.tsx`

```tsx
import { Music } from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"

const RADIUS = { md: "rounded-md", lg: "rounded-lg", xl: "rounded-xl" } as const

interface CoverArtProps {
  src?: string | null
  alt?: string
  className?: string
  rounded?: keyof typeof RADIUS
}

/** Обложка с запасной иконкой: битая ссылка или её отсутствие не оставляют дыру. */
export function CoverArt({ src, alt = "", className, rounded = "md" }: CoverArtProps) {
  const [failed, setFailed] = useState<string | null>(null)
  const broken = !src || failed === src
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-muted", RADIUS[rounded], className)}>
      {broken ? (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <Music className="size-2/5 min-h-4 min-w-4" strokeWidth={1.75} aria-hidden="true" />
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
          className="size-full object-cover"
        />
      )}
    </div>
  )
}
```

**File:** `app/src/features/player/PlayButton.tsx`

```tsx
import { Pause, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { PlayerTrack } from "./store"
import { usePlayback } from "./usePlayback"

const SIZES = { sm: "size-7", md: "size-10", lg: "size-12" } as const
const ICONS = { sm: "size-3.5", md: "size-4", lg: "size-5" } as const

interface PlayButtonProps {
  track: PlayerTrack | null
  size?: keyof typeof SIZES
  className?: string
}

/** Круглая кнопка прослушивания; подпись и иконка показывают текущее состояние. */
export function PlayButton({ track, size = "md", className }: PlayButtonProps) {
  const { isPlaying, toggle } = usePlayback(track)
  const label = isPlaying ? "Пауза" : "Слушать"
  return (
    <Button
      type="button"
      aria-label={track ? `${label}: ${track.title}` : label}
      title={label}
      disabled={!track}
      onClick={(event) => {
        event.stopPropagation()
        toggle()
      }}
      className={cn("rounded-full p-0 shadow-lg", SIZES[size], className)}
    >
      {isPlaying ? (
        <Pause className={cn(ICONS[size], "fill-current")} />
      ) : (
        <Play className={cn(ICONS[size], "translate-x-px fill-current")} />
      )}
    </Button>
  )
}
```

**File:** `app/src/features/player/PlayerProgress.tsx`

```tsx
import { Slider } from "@/components/ui/slider"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"
import { usePlayer } from "./store"

/** Полоса прослушивания текущего трека с перемоткой; для другого трека пусто. */
export function PlayerProgress({ trackId, className }: { trackId: string; className?: string }) {
  const current = usePlayer((state) => state.track?.id === trackId)
  const position = usePlayer((state) => state.position)
  const duration = usePlayer((state) => state.duration)
  if (!current) return null
  return (
    <div className={cn("flex items-center gap-3 text-caption tabular-nums text-muted-foreground", className)}>
      <span className="w-10 text-right">{formatDuration(position)}</span>
      <Slider
        aria-label="Позиция прослушивания"
        value={[Math.min(position, duration || 0)]}
        max={duration || 1}
        step={1}
        onValueChange={([value]) => usePlayer.getState().seek(value)}
        className="flex-1"
      />
      <span className="w-10">{formatDuration(duration)}</span>
    </div>
  )
}
```

**File:** `app/src/features/player/MiniPlayer.tsx`

```tsx
import { Pause, Play, X } from "lucide-react"
import { CoverArt } from "@/components/common/CoverArt"
import { ProgressBar } from "@/components/common/ProgressBar"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useNavigation } from "@/stores/navigation"
import { usePlayer } from "./store"

/** Мини-плеер в подвале бокового меню, пока что-то играет или стоит на паузе. */
export function MiniPlayer() {
  const track = usePlayer((state) => state.track)
  const playing = usePlayer((state) => state.playing)
  const position = usePlayer((state) => state.position)
  const duration = usePlayer((state) => state.duration)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  if (!track) return null
  const { toggle, stop } = usePlayer.getState()
  const label = playing ? "Пауза" : "Играть"

  if (collapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={`${label}: ${track.title}`}
            onClick={toggle}
            className="relative mx-auto mb-1 size-10 shrink-0 overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <CoverArt src={track.cover} className="size-full" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
              {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{track.title}</TooltipContent>
      </Tooltip>
    )
  }

  return (
    <section aria-label="Прослушивание" className="mb-1 rounded-lg border border-border bg-card p-2 animate-rise-in">
      <div className="flex items-center gap-2.5">
        <CoverArt src={track.cover} className="size-9" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-small font-medium">{track.title}</p>
          {track.subtitle && <p className="truncate text-caption text-muted-foreground">{track.subtitle}</p>}
        </div>
        <Button size="icon-sm" variant="ghost" aria-label={label} title={label} onClick={toggle}>
          {playing ? <Pause className="fill-current" /> : <Play className="fill-current" />}
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="Закрыть плеер" title="Закрыть плеер" onClick={stop}>
          <X />
        </Button>
      </div>
      <ProgressBar value={duration ? position / duration : 0} label="Позиция" className="mt-2" />
    </section>
  )
}
```

- [ ] **Step 5: Пробел и подключение плеера к оболочке**

В `app/src/hooks/useHotkeys.ts` тип и вызов обработчика:

```ts
export type HotkeyMap = Record<string, (event: KeyboardEvent) => boolean | void>
```

```ts
        if (!combo.startsWith("mod+") && isEditableTarget(event.target)) return
        if (action(event) === false) return
        event.preventDefault()
        return
```

(вместо прежних строк `event.preventDefault()` и `action(event)`). Комментарий над `useHotkeys` дополнить фразой: «Обработчик, вернувший false, отказывается от клавиши: браузер обработает её сам.»

**File:** `app/src/app/useGlobalHotkeys.ts`

```ts
import { usePlayer } from "@/features/player/store"
import { useHotkeys } from "@/hooks/useHotkeys"
import { useNavigation } from "@/stores/navigation"

const INTERACTIVE =
  "button, a[href], input, textarea, select, summary, [role=button], [role=checkbox], [role=switch], [role=radio], [role=option], [role=tab], [role=menuitem], [role=slider], [contenteditable=true]"

/** Цель нажатия сама отвечает на пробел: кнопка, флажок, ползунок и так далее. */
export function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE) !== null
}

/** Ctrl+K палитра, Ctrl+1..3 разделы, Ctrl+, настройки, пробел плей и пауза превью. */
export function useGlobalHotkeys(): void {
  const navigate = useNavigation((state) => state.navigate)
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  useHotkeys({
    "mod+KeyK": () => setPaletteOpen(!useNavigation.getState().paletteOpen),
    "mod+Digit1": () => navigate("download"),
    "mod+Digit2": () => navigate("queue"),
    "mod+Digit3": () => navigate("organize"),
    "mod+Comma": () => navigate("settings"),
    Space: (event) => {
      const player = usePlayer.getState()
      if (!player.track || isInteractiveTarget(event.target)) return false
      player.toggle()
    },
  })
}
```

В `app/src/components/shell/AppShell.tsx` импорт `import { MiniPlayer } from "@/features/player/MiniPlayer"` и строка `<Sidebar />` становится `<Sidebar footer={<MiniPlayer />} />`.

**File:** `app/src/app/App.tsx`

```tsx
import { QueryClientProvider } from "@tanstack/react-query"
import { queryClient } from "@/api/queries"
import { AppShell } from "@/components/shell/AppShell"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { PlayerHost } from "@/features/player/PlayerHost"
import { ThemeProvider } from "./theme"
import { ThemeSync } from "./ThemeSync"
import { useBackendConnection } from "./useBackendConnection"
import { useEventSync } from "./useEventSync"
import { useGlobalHotkeys } from "./useGlobalHotkeys"

function Runtime() {
  useBackendConnection()
  useEventSync()
  useGlobalHotkeys()
  return (
    <>
      <ThemeSync />
      <PlayerHost />
    </>
  )
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={400}>
          <Runtime />
          <AppShell />
          <Toaster position="bottom-right" duration={4000} closeButton />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 7: Commit**

```bash
git add app/src
git commit -m "Add preview player with mini player in the sidebar and space to play" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Ввод, поиск и приём ссылок

**Files:**
- Create: `app/src/features/download/store.ts`, `app/src/features/download/LinkInput.tsx`, `app/src/features/download/ClipboardHint.tsx`, `app/src/features/download/SourceChips.tsx`, `app/src/features/download/RecentDownloads.tsx`, `app/src/features/download/SearchResults.tsx`, `app/src/features/download/useLinkIntake.ts`, `app/src/components/common/ErrorNotice.tsx`
- Modify: `app/src/app/App.tsx` (`useLinkIntake` в `Runtime`)
- Test: `app/src/features/download/store.test.ts`, `app/src/features/download/LinkInput.test.tsx`, `app/src/features/download/SearchResults.test.tsx`, `app/src/features/download/useLinkIntake.test.tsx`, `app/src/components/common/ErrorNotice.test.tsx`

**Interfaces:**
- Consumes: `parseInput`, `extractUrls`, `displayUrl` (`@/lib/url`); `useSearch`, `useRecentHistory`, `SearchSource`, `SearchItem` (Task 1); `CoverArt`, `PlayButton` (Task 2); `useDelayedFlag`, `isEditableTarget`, `readClipboardText`, `revealPath`, `fileAudioUrl`, `fileCoverUrl`, `ApiError`, `api`, `call`, `useNavigation`, `EmptyState`, `Skeleton`, `ToggleGroup`, `Badge`, `Button`, `Textarea`; `mockApi`, фикстуры (Task 1).
- Produces:
  - `useDownload` (zustand): `input`, `stack: DownloadView[]`, `source: SearchSource`, `clipboardUrl`, `dismissedClipboard`; `setInput`, `setSource`, `submit(text?)`, `openUrls(urls)`, `openResult(url)`, `back()`, `reset()`, `offerClipboard(url | null)`, `dismissClipboard()`; `currentView(state) -> DownloadView`; `type DownloadView = { kind: "home" } | { kind: "search"; query } | { kind: "preview"; url } | { kind: "batch"; urls; dropped }`; `MAX_BATCH = 10`.
  - Компоненты `LinkInput({ compact?, autoFocus? })`, `ClipboardHint`, `SourceChips`, `RecentDownloads`, `SearchResults({ query })`.
  - `useLinkIntake()`: Ctrl+V вне полей, перетаскивание ссылки, подсказка буфера при фокусе окна; открывает раздел «Загрузка».
  - `ErrorNotice({ error, onRetry?, className? })`, `errorActions(action, navigate, onRetry?) -> NoticeAction[]`; вкладки настроек, на которые ведут действия: `settings/download`, `settings/tools` (их наполнит план настроек).

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/features/download/store.test.ts`

```ts
import { beforeEach, describe, expect, it } from "vitest"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState(initial, true)
})

describe("useDownload", () => {
  it("запрос без ссылок открывает поиск", () => {
    useDownload.getState().submit("pink   floyd")
    expect(currentView(useDownload.getState())).toEqual({ kind: "search", query: "pink floyd" })
  })

  it("одна ссылка открывает превью", () => {
    useDownload.getState().submit("https://youtu.be/abc")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/abc" })
  })

  it("несколько ссылок открывают пакет не больше 10", () => {
    const urls = Array.from({ length: 12 }, (_, index) => `https://youtu.be/v${index}`)
    useDownload.getState().submit(urls.join("\n"))
    expect(currentView(useDownload.getState())).toEqual({ kind: "batch", urls: urls.slice(0, 10), dropped: 2 })
  })

  it("пустой ввод ничего не открывает", () => {
    useDownload.getState().submit("   ")
    expect(currentView(useDownload.getState())).toEqual({ kind: "home" })
  })

  it("результат поиска открывается поверх, назад возвращает к поиску и домой", () => {
    useDownload.getState().submit("song")
    useDownload.getState().openResult("https://youtu.be/a")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/a" })
    useDownload.getState().back()
    expect(currentView(useDownload.getState()).kind).toBe("search")
    useDownload.getState().back()
    expect(currentView(useDownload.getState()).kind).toBe("home")
  })

  it("ссылки извне заменяют экран и попадают в поле", () => {
    useDownload.getState().submit("song")
    useDownload.getState().openUrls(["https://youtu.be/a"])
    expect(useDownload.getState().stack).toEqual([{ kind: "preview", url: "https://youtu.be/a" }])
    expect(useDownload.getState().input).toBe("https://youtu.be/a")
  })

  it("скрытая подсказка буфера не возвращается для той же ссылки", () => {
    const store = useDownload.getState()
    store.offerClipboard("https://youtu.be/a")
    expect(useDownload.getState().clipboardUrl).toBe("https://youtu.be/a")
    useDownload.getState().dismissClipboard()
    useDownload.getState().offerClipboard("https://youtu.be/a")
    expect(useDownload.getState().clipboardUrl).toBeNull()
    useDownload.getState().offerClipboard("https://youtu.be/b")
    expect(useDownload.getState().clipboardUrl).toBe("https://youtu.be/b")
  })
})
```

**File:** `app/src/features/download/LinkInput.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { renderWithProviders } from "@/test/render"
import { LinkInput } from "./LinkInput"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState(initial, true)
})

describe("LinkInput", () => {
  it("ссылка открывается по Enter", async () => {
    renderWithProviders(<LinkInput />)
    await userEvent.type(screen.getByLabelText("Ссылка или поисковый запрос"), "https://youtu.be/abc{Enter}")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/abc" })
  })

  it("подпись кнопки зависит от ввода, Shift+Enter переносит строку", async () => {
    renderWithProviders(<LinkInput />)
    const field = screen.getByLabelText("Ссылка или поисковый запрос")
    expect(screen.getByRole("button", { name: "Найти" })).toBeDisabled()
    await userEvent.type(field, "pink floyd")
    expect(screen.getByRole("button", { name: "Найти" })).toBeEnabled()
    await userEvent.clear(field)
    await userEvent.type(field, "https://youtu.be/a{Shift>}{Enter}{/Shift}https://youtu.be/b")
    expect(screen.getByRole("button", { name: "Открыть 2" })).toBeInTheDocument()
    expect(currentView(useDownload.getState()).kind).toBe("home")
  })
})
```

**File:** `app/src/features/download/SearchResults.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeSearchItem } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { SearchResults } from "./SearchResults"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "search", query: "song" }] }, true)
})

function searchRoute(title = "Найденная песня") {
  return ({ body }: { body: unknown }) => {
    const request = body as { query: string; source: string }
    return { query: request.query, source: request.source, items: [makeSearchItem({ title })] }
  }
}

describe("SearchResults", () => {
  it("показывает результаты и открывает превью по клику", async () => {
    const api = mockApi({ "POST /api/search": searchRoute() })
    renderWithProviders(<SearchResults query="song" />)
    await userEvent.click(await screen.findByRole("button", { name: /Найденная песня/ }))
    expect(currentView(useDownload.getState())).toEqual({
      kind: "preview",
      url: "https://music.youtube.com/watch?v=s1",
    })
    expect(api.calls[0].body).toEqual({ query: "song", source: "ytmusic_songs" })
  })

  it("смена источника ищет заново", async () => {
    const api = mockApi({ "POST /api/search": searchRoute() })
    renderWithProviders(<SearchResults query="song" />)
    await screen.findByRole("button", { name: /Найденная песня/ })
    await userEvent.click(screen.getByRole("radio", { name: "SoundCloud" }))
    await vi.waitFor(() => expect(api.calls.at(-1)?.body).toEqual({ query: "song", source: "soundcloud" }))
  })

  it("ошибка показывает действие", async () => {
    mockApi({
      "POST /api/search": () =>
        new Response(JSON.stringify({ detail: { code: "network", message: "Нет сети", action: "retry" } }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }),
    })
    renderWithProviders(<SearchResults query="song" />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Нет сети")
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument()
  })
})
```

**File:** `app/src/features/download/useLinkIntake.test.tsx`

```tsx
import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { currentView, useDownload } from "./store"
import { useLinkIntake } from "./useLinkIntake"

const initialDownload = useDownload.getState()
const initialNavigation = useNavigation.getState()

function Harness() {
  useLinkIntake()
  return <input aria-label="поле" />
}

function paste(target: EventTarget, text: string): Event {
  const event = new Event("paste", { bubbles: true, cancelable: true })
  Object.defineProperty(event, "clipboardData", { value: { getData: () => text } })
  target.dispatchEvent(event)
  return event
}

beforeEach(() => {
  useDownload.setState(initialDownload, true)
  useNavigation.setState(initialNavigation, true)
})

describe("useLinkIntake", () => {
  it("Ctrl+V вне полей открывает превью ссылки в разделе загрузки", () => {
    useNavigation.setState({ section: "queue" })
    render(<Harness />)
    const event = paste(document.body, "смотри https://youtu.be/abc")
    expect(useNavigation.getState().section).toBe("download")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/abc" })
    expect(event.defaultPrevented).toBe(true)
  })

  it("вставка в поле ввода остаётся полю", () => {
    render(<Harness />)
    const event = paste(screen.getByLabelText("поле"), "https://youtu.be/abc")
    expect(currentView(useDownload.getState()).kind).toBe("home")
    expect(event.defaultPrevented).toBe(false)
  })

  it("текст без ссылок не перехватывается", () => {
    render(<Harness />)
    const event = paste(document.body, "просто текст")
    expect(event.defaultPrevented).toBe(false)
  })

  it("перетащенная ссылка открывается", () => {
    render(<Harness />)
    const event = new Event("drop", { bubbles: true, cancelable: true })
    Object.defineProperty(event, "dataTransfer", {
      value: {
        types: ["text/uri-list"],
        getData: (type: string) => (type === "text/uri-list" ? "https://youtu.be/xyz" : ""),
      },
    })
    document.body.dispatchEvent(event)
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/xyz" })
    expect(event.defaultPrevented).toBe(true)
  })
})
```

**File:** `app/src/components/common/ErrorNotice.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { ErrorNotice } from "./ErrorNotice"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("ErrorNotice", () => {
  it("действие из ошибки ведёт в настройки, повтор вызывает колбэк", async () => {
    const retry = vi.fn()
    const error = new ApiError(422, { code: "sign_in", message: "Нужен вход", action: "enable_cookies" })
    renderWithProviders(<ErrorNotice error={error} onRetry={retry} />)
    expect(screen.getByRole("alert")).toHaveTextContent("Нужен вход")
    await userEvent.click(screen.getByRole("button", { name: "Настроить cookies" }))
    expect(useNavigation.getState()).toMatchObject({ section: "settings", tabs: { settings: "download" } })
    await userEvent.click(screen.getByRole("button", { name: "Повторить" }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it("обычная ошибка без действия", () => {
    renderWithProviders(<ErrorNotice error={new Error("сломалось")} />)
    expect(screen.getByRole("alert")).toHaveTextContent("сломалось")
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./store`, `./LinkInput`, `./SearchResults`, `./useLinkIntake` в `features/download` и `./ErrorNotice`.

- [ ] **Step 3: Стор потока и карточка ошибки**

**File:** `app/src/features/download/store.ts`

```ts
import { create } from "zustand"
import type { SearchSource } from "@/api/downloads"
import { parseInput } from "@/lib/url"

export type DownloadView =
  | { kind: "home" }
  | { kind: "search"; query: string }
  | { kind: "preview"; url: string }
  | { kind: "batch"; urls: string[]; dropped: number }

/** Больше ссылок за раз не открывается: каждая это отдельный запрос к yt-dlp. */
export const MAX_BATCH = 10

const HOME: DownloadView = { kind: "home" }

function viewFor(urls: string[]): DownloadView {
  if (urls.length === 1) return { kind: "preview", url: urls[0] }
  return { kind: "batch", urls: urls.slice(0, MAX_BATCH), dropped: Math.max(0, urls.length - MAX_BATCH) }
}

interface DownloadState {
  input: string
  /** Экраны поверх главного: последний показан, «Назад» снимает его. */
  stack: DownloadView[]
  source: SearchSource
  clipboardUrl: string | null
  dismissedClipboard: string | null
  setInput: (input: string) => void
  setSource: (source: SearchSource) => void
  submit: (text?: string) => void
  openUrls: (urls: string[]) => void
  openResult: (url: string) => void
  back: () => void
  reset: () => void
  offerClipboard: (url: string | null) => void
  dismissClipboard: () => void
}

export function currentView(state: Pick<DownloadState, "stack">): DownloadView {
  return state.stack.at(-1) ?? HOME
}

export const useDownload = create<DownloadState>()((set, get) => ({
  input: "",
  stack: [],
  source: "ytmusic_songs",
  clipboardUrl: null,
  dismissedClipboard: null,
  setInput: (input) => set({ input }),
  setSource: (source) => set({ source }),
  submit: (text) => {
    const parsed = parseInput(text ?? get().input)
    if (parsed.kind === "empty") return
    set({ stack: [parsed.kind === "search" ? { kind: "search", query: parsed.query } : viewFor(parsed.urls)] })
  },
  openUrls: (urls) => {
    if (urls.length) set({ stack: [viewFor(urls)], input: urls.join("\n") })
  },
  openResult: (url) => set((state) => ({ stack: [...state.stack, { kind: "preview", url }] })),
  back: () => set((state) => ({ stack: state.stack.slice(0, -1) })),
  reset: () => set({ stack: [], input: "" }),
  offerClipboard: (url) => set((state) => ({ clipboardUrl: url && url !== state.dismissedClipboard ? url : null })),
  dismissClipboard: () =>
    set((state) => ({ dismissedClipboard: state.clipboardUrl ?? state.dismissedClipboard, clipboardUrl: null })),
}))
```

**File:** `app/src/components/common/ErrorNotice.tsx`

```tsx
import { OctagonAlert } from "lucide-react"
import { toast } from "sonner"
import { ApiError, api, call } from "@/api/client"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { type Section, useNavigation } from "@/stores/navigation"

export interface NoticeAction {
  label: string
  run: () => void | Promise<void>
}

type Navigate = (section: Section, tab?: string) => void

/** Кнопки по коду действия из ошибки бэкенда (ACTIONS в downloads/errors.py) и «Повторить». */
export function errorActions(action: string | null, navigate: Navigate, onRetry?: () => void): NoticeAction[] {
  const actions: NoticeAction[] = []
  switch (action) {
    case "enable_cookies":
      actions.push({ label: "Настроить cookies", run: () => navigate("settings", "download") })
      break
    case "set_proxy":
      actions.push({ label: "Настроить прокси", run: () => navigate("settings", "download") })
      break
    case "open_tools":
      actions.push({ label: "Открыть инструменты", run: () => navigate("settings", "tools") })
      break
    case "update_ytdlp":
      actions.push({
        label: "Обновить yt-dlp",
        run: async () => {
          await call(() => api().POST("/api/tools/ytdlp/update"))
          toast.info("Обновление yt-dlp запущено, ход виден в настройках, раздел «Инструменты»")
        },
      })
      break
    case "open_settings":
      actions.push({ label: "Открыть настройки", run: () => navigate("settings") })
      break
  }
  if (onRetry) actions.push({ label: "Повторить", run: onRetry })
  return actions
}

interface ErrorNoticeProps {
  error: unknown
  onRetry?: () => void
  className?: string
}

/** Ошибка с понятным текстом и действием: что делать дальше, а не только что сломалось. */
export function ErrorNotice({ error, onRetry, className }: ErrorNoticeProps) {
  const navigate = useNavigation((state) => state.navigate)
  const info = error instanceof ApiError ? error.info : null
  const message = error instanceof Error ? error.message : "Неизвестная ошибка"
  const actions = errorActions(info?.action ?? null, navigate, onRetry)
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-4 animate-rise-in",
        className,
      )}
    >
      <OctagonAlert className="mt-0.5 size-5 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{message}</p>
        {actions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {actions.map((action, index) => (
              <Button
                key={action.label}
                size="sm"
                variant={index === 0 ? "default" : "outline"}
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
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: Поле, подсказка буфера, источники, недавние загрузки, поиск**

**File:** `app/src/features/download/LinkInput.tsx`

```tsx
import { Link2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { parseInput } from "@/lib/url"
import { cn } from "@/lib/utils"
import { useDownload } from "./store"

interface LinkInputProps {
  compact?: boolean
  autoFocus?: boolean
}

/** Поле ссылки или запроса: Enter открывает, Shift+Enter переносит строку для нескольких ссылок. */
export function LinkInput({ compact = false, autoFocus = false }: LinkInputProps) {
  const input = useDownload((state) => state.input)
  const setInput = useDownload((state) => state.setInput)
  const submit = useDownload((state) => state.submit)
  const parsed = parseInput(input)
  const count = parsed.kind === "urls" ? parsed.urls.length : 0
  const action = count > 1 ? `Открыть ${count}` : count === 1 ? "Открыть" : "Найти"
  const Icon = parsed.kind === "urls" ? Link2 : Search

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className={cn(
        "flex items-start gap-2 rounded-xl border border-border bg-card shadow-sm transition-[border-color,box-shadow] duration-120 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20",
        compact ? "p-1.5" : "p-2.5",
      )}
    >
      <Icon
        className={cn("ml-2 shrink-0 text-muted-foreground", compact ? "mt-2 size-4" : "mt-3 size-5")}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <Textarea
        aria-label="Ссылка или поисковый запрос"
        placeholder="Вставьте ссылку или введите запрос"
        value={input}
        autoFocus={autoFocus}
        rows={1}
        onChange={(event) => setInput(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
          }
        }}
        className={cn(
          "max-h-40 min-h-0 flex-1 resize-none border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 dark:bg-transparent",
          compact ? "py-1.5 text-body md:text-body" : "py-2 text-subtitle md:text-subtitle",
        )}
      />
      <Button type="submit" size={compact ? "default" : "lg"} disabled={parsed.kind === "empty"} className="shrink-0">
        {action}
      </Button>
    </form>
  )
}
```

**File:** `app/src/features/download/ClipboardHint.tsx`

```tsx
import { ClipboardPaste, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { displayUrl } from "@/lib/url"
import { useDownload } from "./store"

/** Подсказка при фокусе окна: в буфере ссылка, её можно открыть одним нажатием. */
export function ClipboardHint() {
  const url = useDownload((state) => state.clipboardUrl)
  const openUrls = useDownload((state) => state.openUrls)
  const dismiss = useDownload((state) => state.dismissClipboard)
  if (!url) return null
  return (
    <div
      role="status"
      className="mt-3 flex items-center gap-3 rounded-lg border border-primary/25 bg-primary/8 px-3 py-2 text-small animate-rise-in"
    >
      <ClipboardPaste className="size-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
      <span className="shrink-0 text-muted-foreground">В буфере ссылка</span>
      <span className="min-w-0 flex-1 truncate font-medium" title={url}>
        {displayUrl(url)}
      </span>
      <Button
        size="sm"
        onClick={() => {
          dismiss()
          openUrls([url])
        }}
      >
        Вставить
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label="Скрыть подсказку" title="Скрыть подсказку" onClick={dismiss}>
        <X />
      </Button>
    </div>
  )
}
```

**File:** `app/src/features/download/SourceChips.tsx`

```tsx
import { Badge } from "@/components/ui/badge"

const SOURCES = ["YouTube", "YouTube Music", "SoundCloud", "Bandcamp", "VK"] as const

/** Чипы поддерживаемых источников под полем ввода. */
export function SourceChips() {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="text-small text-muted-foreground">Работает с</span>
      {SOURCES.map((source) => (
        <Badge key={source} variant="outline" className="font-normal">
          {source}
        </Badge>
      ))}
      <span className="text-small text-muted-foreground">и сотнями других сайтов, которые знает yt-dlp</span>
    </div>
  )
}
```

**File:** `app/src/features/download/RecentDownloads.tsx`

```tsx
import { FolderOpen } from "lucide-react"
import { type HistoryItem, useRecentHistory } from "@/api/downloads"
import { fileAudioUrl, fileCoverUrl } from "@/api/client"
import { CoverArt } from "@/components/common/CoverArt"
import { Button } from "@/components/ui/button"
import { PlayButton } from "@/features/player/PlayButton"
import { formatRelative } from "@/lib/format"
import { revealPath } from "@/lib/platform"

/** Лента последних загрузок на главном экране: послушать, показать в проводнике. */
export function RecentDownloads() {
  const history = useRecentHistory(6)
  const items = history.data ?? []
  if (!items.length) return null
  return (
    <section aria-labelledby="recent-downloads" className="mt-10">
      <h2 id="recent-downloads" className="mb-3 text-subtitle font-semibold">
        Недавние загрузки
      </h2>
      <ul className="grid gap-1">
        {items.map((item, index) => (
          <RecentRow key={item.item_id} item={item} index={index} />
        ))}
      </ul>
    </section>
  )
}

function RecentRow({ item, index }: { item: HistoryItem; index: number }) {
  const path = item.exists ? item.path : null
  const title = item.title ?? "Без названия"
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 9) * 25}ms` }}
      className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors duration-120 hover:bg-accent animate-rise-in"
    >
      <CoverArt src={path ? fileCoverUrl(path) : null} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-small text-muted-foreground">
          {[item.artist, item.album].filter(Boolean).join(" · ")}
        </p>
      </div>
      <span className="shrink-0 text-caption text-muted-foreground">{formatRelative(item.downloaded_at)}</span>
      {path && (
        <>
          <PlayButton
            size="sm"
            track={{
              id: `file:${path}`,
              src: fileAudioUrl(path) ?? "",
              title,
              subtitle: item.artist,
              cover: fileCoverUrl(path),
            }}
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Показать в проводнике"
            title="Показать в проводнике"
            onClick={() => void revealPath(path)}
          >
            <FolderOpen />
          </Button>
        </>
      )}
    </li>
  )
}
```

**File:** `app/src/features/download/SearchResults.tsx`

```tsx
import { ChevronRight, SearchX } from "lucide-react"
import { type SearchItem, type SearchSource, useSearch } from "@/api/downloads"
import { CoverArt } from "@/components/common/CoverArt"
import { EmptyState } from "@/components/common/EmptyState"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { formatDuration } from "@/lib/format"
import { useDownload } from "./store"

const SOURCES: readonly { value: SearchSource; label: string }[] = [
  { value: "ytmusic_songs", label: "Песни" },
  { value: "ytmusic_albums", label: "Альбомы" },
  { value: "youtube", label: "YouTube" },
  { value: "soundcloud", label: "SoundCloud" },
]

const KIND_LABELS: Partial<Record<SearchItem["kind"], string>> = { album: "Альбом", playlist: "Плейлист" }

const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

/** Результаты поиска с выбором источника; клик открывает превью поверх. */
export function SearchResults({ query }: { query: string }) {
  const source = useDownload((state) => state.source)
  const setSource = useDownload((state) => state.setSource)
  const openResult = useDownload((state) => state.openResult)
  const search = useSearch(query, source)
  const slow = useDelayedFlag(search.isPending, 300)

  return (
    <section aria-label={`Результаты поиска: ${query}`}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Где искать"
          value={source}
          onValueChange={(value) => value && setSource(value as SearchSource)}
        >
          {SOURCES.map(({ value, label }) => (
            <ToggleGroupItem key={value} value={value} className={SELECTED}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {source.startsWith("ytmusic") && <span className="text-small text-muted-foreground">в YouTube Music</span>}
      </div>
      {search.isPending ? (
        slow ? (
          <ResultsSkeleton />
        ) : null
      ) : search.isError ? (
        <ErrorNotice error={search.error} onRetry={() => void search.refetch()} />
      ) : search.data.items.length === 0 ? (
        <EmptyState icon={SearchX} title="Ничего не нашлось" description="Попробуйте другой источник или уточните запрос" />
      ) : (
        <ul className="overflow-hidden rounded-xl border border-border bg-card">
          {search.data.items.map((item, index) => (
            <SearchRow key={item.url} item={item} index={index} onOpen={() => openResult(item.url)} />
          ))}
        </ul>
      )}
    </section>
  )
}

function SearchRow({ item, index, onOpen }: { item: SearchItem; index: number; onOpen: () => void }) {
  const meta = [item.artist, item.album, item.year].filter(Boolean).join(" · ")
  const kind = KIND_LABELS[item.kind]
  return (
    <li
      style={{ animationDelay: `${Math.min(index, 9) * 25}ms` }}
      className="border-b border-border last:border-b-0 animate-rise-in"
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors duration-120 hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <CoverArt src={item.thumbnail} className="size-11" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.title}</span>
          {meta && <span className="block truncate text-small text-muted-foreground">{meta}</span>}
        </span>
        {kind && <Badge variant="secondary">{kind}</Badge>}
        {item.duration ? (
          <span className="shrink-0 text-small tabular-nums text-muted-foreground">{formatDuration(item.duration)}</span>
        ) : null}
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </button>
    </li>
  )
}

function ResultsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Ищу" className="overflow-hidden rounded-xl border border-border bg-card">
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
          <Skeleton className="size-11 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 5: Приём ссылок из буфера и перетаскивания**

**File:** `app/src/features/download/useLinkIntake.ts`

```ts
import { useEffect } from "react"
import { isEditableTarget } from "@/hooks/useHotkeys"
import { readClipboardText } from "@/lib/platform"
import { extractUrls } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { useDownload } from "./store"

function open(urls: string[]): boolean {
  if (!urls.length) return false
  useNavigation.getState().navigate("download")
  useDownload.getState().openUrls(urls)
  return true
}

/**
 * Ссылки, пришедшие не через поле: Ctrl+V вне полей ввода, перетаскивание в
 * окно, подсказка о ссылке в буфере при фокусе окна. Работает в любом разделе
 * и открывает «Загрузку».
 */
export function useLinkIntake(): void {
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return
      if (open(extractUrls(event.clipboardData?.getData("text") ?? ""))) event.preventDefault()
    }
    const onDragOver = (event: DragEvent) => {
      const types = Array.from(event.dataTransfer?.types ?? [])
      if (types.includes("text/uri-list") || types.includes("text/plain")) event.preventDefault()
    }
    const onDrop = (event: DragEvent) => {
      const data = event.dataTransfer
      if (!data) return
      const uriList = data.getData("text/uri-list")
      if (!uriList && isEditableTarget(event.target)) return
      if (open(extractUrls(uriList || data.getData("text/plain")))) event.preventDefault()
    }
    const onFocus = () => {
      void readClipboardText().then((text) => useDownload.getState().offerClipboard(extractUrls(text)[0] ?? null))
    }
    window.addEventListener("paste", onPaste)
    window.addEventListener("dragover", onDragOver)
    window.addEventListener("drop", onDrop)
    window.addEventListener("focus", onFocus)
    onFocus()
    return () => {
      window.removeEventListener("paste", onPaste)
      window.removeEventListener("dragover", onDragOver)
      window.removeEventListener("drop", onDrop)
      window.removeEventListener("focus", onFocus)
    }
  }, [])
}
```

В `app/src/app/App.tsx` импорт `import { useLinkIntake } from "@/features/download/useLinkIntake"` и вызов `useLinkIntake()` в `Runtime` после `useGlobalHotkeys()`.

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты. Если ToggleGroup в jsdom отдаёт пункты с ролью `button`, а не `radio`, роль в тестах этой задачи меняется на фактическую (решение записывается в журнал).

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 7: Commit**

```bash
git add app/src
git commit -m "Add link input, search results, clipboard and drag-and-drop intake for downloads" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Превью трека

**Files:**
- Create: `app/src/components/common/FormField.tsx`, `app/src/components/common/SettingRow.tsx`, `app/src/components/common/StatusBadge.tsx`, `app/src/hooks/useDebouncedValue.ts`, `app/src/features/download/options.ts`, `app/src/features/download/PreviewHeader.tsx`, `app/src/features/download/PreviewSkeleton.tsx`, `app/src/features/download/MetadataCard.tsx`, `app/src/features/download/PredictionCard.tsx`, `app/src/features/download/ChaptersCard.tsx`, `app/src/features/download/OptionsCard.tsx`, `app/src/features/download/DownloadBar.tsx`, `app/src/features/download/TrackPreview.tsx`
- Modify: `app/src/lib/format.ts` (формы `CHAPTERS`)
- Test: `app/src/hooks/useDebouncedValue.test.ts`, `app/src/features/download/OptionsCard.test.tsx`, `app/src/features/download/TrackPreview.test.tsx`

**Interfaces:**
- Consumes: Task 1 (`useSettings`, `usePresets`, `useCreatePreset`, `usePrediction`, `useCreateJob`, `describeOutcome`, `downloadSteps`, `bestFormat`, `streamLabel`, `codecOf`, `toEditable`, `tagPatch`, `predictionStatus`, `candidateLine`, `mockApi`, фикстуры), Task 2 (`CoverArt`, `PlayButton`, `PlayerProgress`, `PlayerTrack`), Task 3 (`useDownload.reset`), план 3a (`previewAudioUrl`, `openUrl`, `SOURCE_LABELS`, `sourceOf`, формат и формы слов, `useNavigation`).
- Produces:
  - `FormField({ label, hint?, className?, ...inputProps })`, `SettingRow({ title, description?, htmlFor?, children, className? })`, `StatusBadge({ tone, icon, children, className? })` с тонами `success | warning | destructive | info | muted | primary`; `useDebouncedValue(value, delay)`.
  - `useDownloadOptions() -> { presetId: string | null, options, presets, choosePreset(preset), update(patch) }`, `type DownloadOptionsState`, `DEFAULT_OPTIONS`.
  - `PreviewHeader({ cover, title, subtitle?, badges?, play?, size?: "lg" | "md", children? })`, `PreviewSkeleton`, `MetadataCard({ tags, onChange })`, `PredictionCard({ query, idle?, action? })`, `ChaptersCard({ chapters, split, onSplitChange })`, `OptionsCard({ state, formats })`, `DownloadBar({ steps, label, busy?, disabled?, onDownload })`, `TrackPreview({ probe })`.
  - Тело задания одиночного трека: `{ probe_id, entry_ids: [entry.id], mode: "tracks", options: { ...options, split_chapters }, overrides: { [entry.id]: patch } | {} }`; после успеха тост с действием «Открыть очередь» и возврат на главный экран загрузки.

- [ ] **Step 1: Write the failing tests**

**File:** `app/src/hooks/useDebouncedValue.test.ts`

```ts
import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useDebouncedValue } from "./useDebouncedValue"

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("useDebouncedValue", () => {
  it("отдаёт новое значение после паузы во вводе", () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 500), {
      initialProps: { value: "a" },
    })
    expect(result.current).toBe("a")
    rerender({ value: "ab" })
    act(() => vi.advanceTimersByTime(300))
    rerender({ value: "abc" })
    act(() => vi.advanceTimersByTime(300))
    expect(result.current).toBe("a")
    act(() => vi.advanceTimersByTime(200))
    expect(result.current).toBe("abc")
  })
})
```

**File:** `app/src/features/download/OptionsCard.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import type { Preset } from "@/api/downloads"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeFormat, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"

function Harness() {
  const state = useDownloadOptions()
  return <OptionsCard state={state} formats={[makeFormat(), makeFormat({ format_id: "140", acodec: "mp4a.40.2", abr: 129 })]} />
}

function setup() {
  const saved: Preset = {
    id: "mine",
    name: "Мой",
    options: { format: "mp3", mp3_quality: "v0", sponsorblock: true, split_chapters: false },
    builtin: false,
  }
  const api = mockApi({ "POST /api/presets": () => saved, "GET /api/presets": () => [...PRESETS, saved] })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<Harness />, client)
  return api
}

describe("OptionsCard", () => {
  it("по умолчанию пресет из настроек, правка формата даёт свои настройки", async () => {
    setup()
    expect(screen.getByRole("combobox", { name: "Пресет" })).toHaveTextContent("Оригинал")
    await userEvent.click(screen.getByRole("radio", { name: "MP3" }))
    expect(screen.getByRole("combobox", { name: "Пресет" })).toHaveTextContent("Свои настройки")
    expect(screen.getByRole("radio", { name: "320 CBR" })).toBeInTheDocument()
  })

  it("сохраняет свой пресет и выбирает его", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("radio", { name: "MP3" }))
    await userEvent.click(screen.getByRole("radio", { name: "V0" }))
    await userEvent.click(screen.getByRole("button", { name: "Сохранить как пресет" }))
    await userEvent.type(screen.getByLabelText("Название"), "Мой")
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.method === "POST" && call.path === "/api/presets")?.body).toEqual({
        name: "Мой",
        options: { format: "mp3", mp3_quality: "v0", sponsorblock: true, split_chapters: false },
      }),
    )
    await vi.waitFor(() => expect(screen.getByRole("combobox", { name: "Пресет" })).toHaveTextContent("Мой"))
  })

  it("список аудиопотоков раскрывается", async () => {
    setup()
    await userEvent.click(screen.getByRole("button", { name: "Аудиопотоки (2)" }))
    expect(screen.getByRole("cell", { name: "AAC" })).toBeInTheDocument()
  })
})
```

**File:** `app/src/features/download/TrackPreview.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProbeResult } from "@/api/downloads"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeJob, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { currentView, useDownload } from "./store"
import { TrackPreview } from "./TrackPreview"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "preview", url: "https://youtu.be/e1" }] }, true)
})

function setup(probe: ProbeResult = makeProbe()) {
  const api = mockApi({ "POST /api/predict": () => makePrediction(), "POST /api/jobs": () => makeJob() })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<TrackPreview probe={probe} />, client)
  return api
}

describe("TrackPreview", () => {
  it("показывает трек, формат и прогноз", async () => {
    setup()
    expect(screen.getByRole("heading", { name: "Song" })).toBeInTheDocument()
    expect(screen.getByText("Opus 160 kbps, без перекодирования")).toBeInTheDocument()
    expect(await screen.findByText("Надёжное совпадение")).toBeInTheDocument()
    expect(screen.getByText("Band\\Album (2001)\\01 - Song.opus")).toBeInTheDocument()
  })

  it("правка названия уходит в задание, после постановки экран сбрасывается", async () => {
    const api = setup()
    const title = screen.getByLabelText("Название")
    await userEvent.clear(title)
    await userEvent.type(title, "Song (Live)")
    await userEvent.click(screen.getByRole("button", { name: "Скачать" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/jobs")).toBe(true))
    expect(api.calls.find((call) => call.path === "/api/jobs")?.body).toEqual({
      probe_id: "p1",
      entry_ids: ["e1"],
      mode: "tracks",
      options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
      overrides: { e1: { title: "Song (Live)" } },
    })
    await vi.waitFor(() => expect(currentView(useDownload.getState()).kind).toBe("home"))
  })

  it("выбор MP3 меняет сводку", async () => {
    setup()
    await userEvent.click(screen.getByRole("radio", { name: "MP3" }))
    expect(
      screen.getByText("MP3 320 kbps, перекодирование из Opus 160 kbps, качество не вырастет"),
    ).toBeInTheDocument()
  })

  it("главы предлагают разбивку и попадают в опции задания", async () => {
    const chapters = [
      { title: "Intro", start: 0, end: 60 },
      { title: "Main", start: 60, end: 180 },
      { title: "Outro", start: 180, end: 215 },
    ]
    const api = setup(makeProbe({ chapters }))
    await userEvent.click(screen.getByLabelText("Разбить на треки по главам"))
    expect(screen.getByText("разбивка на 3 трека по главам")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.path === "/api/jobs")?.body).toMatchObject({
        options: { split_chapters: true },
      }),
    )
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./useDebouncedValue`, `./OptionsCard`, `./options`, `./TrackPreview`.

- [ ] **Step 3: Общие компоненты и задержка**

В `app/src/lib/format.ts` после `GROUPS` добавить:

```ts
export const CHAPTERS: PluralForms = ["глава", "главы", "глав"]
```

**File:** `app/src/hooks/useDebouncedValue.ts`

```ts
import { useEffect, useState } from "react"

/** Значение, переставшее меняться на delay мс: прогноз не пересчитывается на каждую букву. */
export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
```

**File:** `app/src/components/common/FormField.tsx`

```tsx
import { type ComponentProps, useId } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type FormFieldProps = { label: string; hint?: string; className?: string } & Omit<
  ComponentProps<typeof Input>,
  "className" | "id"
>

/** Поле с подписью и подсказкой; подпись связана с полем для экранных дикторов. */
export function FormField({ label, hint, className, ...input }: FormFieldProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-describedby={hintId} {...input} />
      {hint && (
        <p id={hintId} className="text-caption text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
```

**File:** `app/src/components/common/SettingRow.tsx`

```tsx
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface SettingRowProps {
  title: string
  description?: ReactNode
  htmlFor?: string
  children: ReactNode
  className?: string
}

/** Строка настройки как в Параметрах Windows 11: название и пояснение слева, контрол справа. */
export function SettingRow({ title, description, htmlFor, children, className }: SettingRowProps) {
  return (
    <div className={cn("flex items-center justify-between gap-6 py-3 first:pt-0 last:pb-0", className)}>
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="block text-body font-medium">
            {title}
          </label>
        ) : (
          <p className="text-body font-medium">{title}</p>
        )}
        {description && <p className="mt-0.5 text-small text-muted-foreground">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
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
  className?: string
}

/** Статус иконкой и текстом, не только цветом. */
export function StatusBadge({ tone, icon: Icon, children, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium",
        TONES[tone],
        className,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2} aria-hidden="true" />
      {children}
    </span>
  )
}
```

- [ ] **Step 4: Опции загрузки**

**File:** `app/src/features/download/options.ts`

```ts
import { useMemo, useState } from "react"
import { type DownloadOptions, type Preset, usePresets } from "@/api/downloads"
import { useSettings } from "@/api/queries"

export const DEFAULT_OPTIONS: DownloadOptions = {
  format: "original",
  mp3_quality: "320",
  sponsorblock: true,
  split_chapters: false,
}

interface Choice {
  presetId: string | null
  options: DownloadOptions
}

/**
 * Опции загрузки: по умолчанию пресет из настроек (download.preset_id). Правка
 * любого поля превращает выбор в «Свои настройки» (presetId null).
 */
export function useDownloadOptions() {
  const settings = useSettings().data
  const presets = usePresets().data
  const [choice, setChoice] = useState<Choice | null>(null)
  const fallback = useMemo<Choice>(() => {
    const wanted = settings?.download.preset_id ?? "original"
    const preset = presets?.find((item) => item.id === wanted) ?? presets?.[0]
    return preset ? { presetId: preset.id, options: preset.options } : { presetId: "original", options: DEFAULT_OPTIONS }
  }, [settings, presets])
  const current = choice ?? fallback
  return {
    presetId: current.presetId,
    options: current.options,
    presets: presets ?? [],
    choosePreset: (preset: Preset) => setChoice({ presetId: preset.id, options: preset.options }),
    update: (patch: Partial<DownloadOptions>) => setChoice({ presetId: null, options: { ...current.options, ...patch } }),
  }
}

export type DownloadOptionsState = ReturnType<typeof useDownloadOptions>
```

**File:** `app/src/features/download/OptionsCard.tsx`

```tsx
import { ChevronDown } from "lucide-react"
import { type FormEvent, useId, useState } from "react"
import { toast } from "sonner"
import { type DownloadOptions, type FormatInfo, type Preset, useCreatePreset } from "@/api/downloads"
import { FormField } from "@/components/common/FormField"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatBytes } from "@/lib/format"
import type { DownloadOptionsState } from "./options"
import { codecOf } from "./outcome"

const FORMATS: readonly { value: DownloadOptions["format"]; label: string }[] = [
  { value: "original", label: "Оригинал" },
  { value: "mp3", label: "MP3" },
  { value: "m4a", label: "M4A" },
  { value: "opus", label: "Opus" },
  { value: "flac", label: "FLAC" },
]

const CUSTOM = "custom"
const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
const kilohertz = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 })

interface OptionsCardProps {
  state: DownloadOptionsState
  formats: readonly FormatInfo[]
}

/** Формат и обработка загрузки: пресет, формат, качество MP3, SponsorBlock, потоки источника. */
export function OptionsCard({ state, formats }: OptionsCardProps) {
  const [saving, setSaving] = useState(false)
  const sponsorId = useId()
  const { options } = state

  return (
    <Card>
      <CardHeader>
        <CardTitle>Опции</CardTitle>
        <CardDescription>Формат и обработка этой загрузки</CardDescription>
        <CardAction>
          <Button variant="link" size="sm" onClick={() => setSaving(true)}>
            Сохранить как пресет
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        <SettingRow title="Пресет">
          <Select
            value={state.presetId ?? CUSTOM}
            onValueChange={(id) => {
              const preset = state.presets.find((item) => item.id === id)
              if (preset) state.choosePreset(preset)
            }}
          >
            <SelectTrigger aria-label="Пресет" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {state.presets.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {preset.name}
                </SelectItem>
              ))}
              {state.presetId === null && (
                <SelectItem value={CUSTOM} disabled>
                  Свои настройки
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow title="Формат" className="flex-wrap">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="Формат"
            value={options.format}
            onValueChange={(value) => value && state.update({ format: value as DownloadOptions["format"] })}
          >
            {FORMATS.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value} className={SELECTED}>
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
        {options.format === "mp3" && (
          <SettingRow title="Качество MP3" description="320 CBR для любых плееров, V0 меньше по размеру">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={0}
              aria-label="Качество MP3"
              value={options.mp3_quality}
              onValueChange={(value) => value && state.update({ mp3_quality: value as DownloadOptions["mp3_quality"] })}
            >
              <ToggleGroupItem value="320" className={SELECTED}>
                320 CBR
              </ToggleGroupItem>
              <ToggleGroupItem value="v0" className={SELECTED}>
                V0
              </ToggleGroupItem>
            </ToggleGroup>
          </SettingRow>
        )}
        <SettingRow title="SponsorBlock" description="Вырезать немузыкальные вставки" htmlFor={sponsorId}>
          <Switch
            id={sponsorId}
            checked={options.sponsorblock}
            onCheckedChange={(checked) => state.update({ sponsorblock: checked })}
          />
        </SettingRow>
        {formats.length > 0 && <FormatsList formats={formats} />}
      </CardContent>
      <SavePresetDialog open={saving} onOpenChange={setSaving} options={options} onSaved={state.choosePreset} />
    </Card>
  )
}

function FormatsList({ formats }: { formats: readonly FormatInfo[] }) {
  return (
    <Collapsible className="group/formats pt-3">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <ChevronDown className="transition-transform duration-180 group-data-[state=open]/formats:rotate-180" />
          Аудиопотоки ({formats.length})
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <table className="mt-2 w-full text-small">
          <thead className="text-left text-caption text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Кодек</th>
              <th className="py-1 font-medium">Битрейт</th>
              <th className="py-1 font-medium">Частота</th>
              <th className="py-1 text-right font-medium">Размер</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {formats.map((format) => (
              <tr key={format.format_id} className="border-t border-border">
                <td className="py-1.5">{codecOf(format).label}</td>
                <td className="py-1.5">{format.abr ? `${Math.round(format.abr)} kbps` : "-"}</td>
                <td className="py-1.5">{format.asr ? `${kilohertz.format(format.asr / 1000)} кГц` : "-"}</td>
                <td className="py-1.5 text-right">{formatBytes(format.filesize)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CollapsibleContent>
    </Collapsible>
  )
}

interface SavePresetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  options: DownloadOptions
  onSaved: (preset: Preset) => void
}

function SavePresetDialog({ open, onOpenChange, options, onSaved }: SavePresetDialogProps) {
  const [name, setName] = useState("")
  const create = useCreatePreset()

  const save = (event: FormEvent) => {
    event.preventDefault()
    create.mutate(
      { name: name.trim(), options },
      {
        onSuccess: (preset) => {
          onSaved(preset)
          toast.success(`Пресет «${preset.name}» сохранён`)
          setName("")
          onOpenChange(false)
        },
        onError: (error) => toast.error(error instanceof Error ? error.message : "Не удалось сохранить пресет"),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Новый пресет</DialogTitle>
            <DialogDescription>Запомнит формат, качество и SponsorBlock для следующих загрузок.</DialogDescription>
          </DialogHeader>
          <FormField
            label="Название"
            value={name}
            autoFocus
            placeholder="Например, MP3 для машины"
            onChange={(event) => setName(event.target.value)}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Отмена
            </Button>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              Сохранить
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
```

- [ ] **Step 5: Шапка, карточки, панель, превью трека**

**File:** `app/src/features/download/PreviewHeader.tsx`

```tsx
import type { ReactNode } from "react"
import { CoverArt } from "@/components/common/CoverArt"
import { PlayButton } from "@/features/player/PlayButton"
import { PlayerProgress } from "@/features/player/PlayerProgress"
import type { PlayerTrack } from "@/features/player/store"
import { cn } from "@/lib/utils"

interface PreviewHeaderProps {
  cover: string | null
  title: string
  subtitle?: string | null
  badges?: ReactNode
  play?: PlayerTrack | null
  size?: "lg" | "md"
  children?: ReactNode
}

/** Шапка превью: обложка, под ней сильно размытая копия, название, бейджи, прослушивание. */
export function PreviewHeader({ cover, title, subtitle, badges, play, size = "lg", children }: PreviewHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden rounded-2xl border border-border">
      {cover && (
        <img
          src={cover}
          alt=""
          aria-hidden="true"
          draggable={false}
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 -z-10 size-full scale-125 object-cover opacity-35 blur-3xl saturate-150"
        />
      )}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-background/10 to-background/70" />
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-end">
        <div className="relative shrink-0">
          <CoverArt src={cover} rounded="xl" className={cn("shadow-2xl", size === "lg" ? "size-60" : "size-40")} />
          {play && <PlayButton track={play} size="lg" className="absolute right-3 bottom-3" />}
        </div>
        <div className="min-w-0 flex-1 pb-1">
          <h2 className="line-clamp-2 text-display leading-tight font-semibold tracking-tight">{title}</h2>
          {subtitle && <p className="mt-1 truncate text-subtitle text-muted-foreground">{subtitle}</p>}
          {badges && <div className="mt-4 flex flex-wrap items-center gap-2">{badges}</div>}
          {play && <PlayerProgress trackId={play.id} className="mt-4 max-w-md" />}
          {children}
        </div>
      </div>
    </header>
  )
}
```

**File:** `app/src/features/download/PreviewSkeleton.tsx`

```tsx
import { Skeleton } from "@/components/ui/skeleton"

/** Скелетон превью: появляется, только если проба идёт дольше 300 мс. */
export function PreviewSkeleton() {
  return (
    <div aria-busy="true" aria-label="Загружаю превью" className="animate-rise-in">
      <div className="flex flex-col gap-6 rounded-2xl border border-border p-6 sm:flex-row sm:items-end">
        <Skeleton className="size-60 rounded-xl" />
        <div className="flex flex-1 flex-col gap-3 pb-1">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-5 w-1/3" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
        </div>
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  )
}
```

**File:** `app/src/features/download/MetadataCard.tsx`

```tsx
import type { ChangeEvent } from "react"
import { FormField } from "@/components/common/FormField"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { EditableTags } from "./tags"

interface MetadataCardProps {
  tags: EditableTags
  onChange: (tags: EditableTags) => void
}

/** Теги до загрузки: название, исполнитель, альбом, год, номер трека. */
export function MetadataCard({ tags, onChange }: MetadataCardProps) {
  const bind = (key: keyof EditableTags) => ({
    value: tags[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange({ ...tags, [key]: event.target.value }),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Метаданные</CardTitle>
        <CardDescription>Попадут в теги файла; организация может уточнить их по MusicBrainz</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <FormField label="Название" className="col-span-2" {...bind("title")} />
        <FormField label="Исполнитель" className="col-span-2" {...bind("artist")} />
        <FormField label="Альбом" className="col-span-2" {...bind("album")} />
        <FormField label="Год" inputMode="numeric" placeholder="2001" {...bind("year")} />
        <FormField label="Номер трека" inputMode="numeric" {...bind("tracknumber")} />
      </CardContent>
    </Card>
  )
}
```

**File:** `app/src/features/download/PredictionCard.tsx`

```tsx
import type { UseQueryResult } from "@tanstack/react-query"
import { CircleCheck, CircleHelp, ExternalLink, Inbox, type LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import type { Prediction } from "@/api/downloads"
import { CoverArt } from "@/components/common/CoverArt"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { FILES, countLabel, formatPercent } from "@/lib/format"
import { openUrl } from "@/lib/platform"
import { type PredictionTone, candidateLine, predictionStatus } from "./prediction"

const ICONS: Record<PredictionTone, LucideIcon> = { success: CircleCheck, warning: CircleHelp, muted: Inbox }

interface PredictionCardProps {
  query: UseQueryResult<Prediction>
  /** Прогноз ещё не запрашивали: для альбома он по кнопке. */
  idle?: boolean
  action?: ReactNode
}

/** «Как будет сохранено»: прогноз релиза, обложки и путей, подписанный как прогноз. */
export function PredictionCard({ query, idle = false, action }: PredictionCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Как будет сохранено</CardTitle>
        <CardDescription>Прогноз по MusicBrainz; окончательно решит организация после загрузки</CardDescription>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>
        {idle ? (
          <p className="text-small text-muted-foreground">
            Проверка найдёт релиз и покажет, куда лягут файлы и какая будет обложка.
          </p>
        ) : query.isPending ? (
          <div aria-busy="true" aria-label="Ищу релиз" className="grid gap-3">
            <Skeleton className="h-6 w-44 rounded-full" />
            <div className="flex items-center gap-3">
              <Skeleton className="size-14 rounded-md" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          </div>
        ) : query.isError ? (
          <p role="alert" className="text-small text-destructive">
            {query.error instanceof Error ? query.error.message : "Прогноз не получился"}
          </p>
        ) : (
          <PredictionBody prediction={query.data} />
        )}
      </CardContent>
    </Card>
  )
}

function PredictionBody({ prediction }: { prediction: Prediction }) {
  const status = predictionStatus(prediction.status)
  const match = prediction.match
  const paths = prediction.tracks.map((track) => track.target_relative)
  const musicbrainz = match?.musicbrainz_url ?? null
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={status.tone} icon={ICONS[status.tone]}>
          {status.label}
        </StatusBadge>
        <span className="text-small text-muted-foreground">{status.description}</span>
      </div>
      {match && (
        <div className="flex items-center gap-3">
          <CoverArt src={prediction.cover_url ?? match.cover_url} className="size-14" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{match.title}</p>
            <p className="truncate text-small text-muted-foreground">{candidateLine(match)}</p>
            <p className="text-caption text-muted-foreground tabular-nums">Совпадение {formatPercent(match.score)}</p>
          </div>
          {musicbrainz && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Открыть в MusicBrainz"
              title="Открыть в MusicBrainz"
              onClick={() => void openUrl(musicbrainz)}
            >
              <ExternalLink />
            </Button>
          )}
        </div>
      )}
      {paths.length > 0 && (
        <ul className="grid gap-1 rounded-lg bg-muted/60 p-2.5 font-mono text-caption">
          {paths.slice(0, 4).map((path) => (
            <li key={path} className="truncate" title={path}>
              {path}
            </li>
          ))}
          {paths.length > 4 && <li className="text-muted-foreground">и ещё {countLabel(paths.length - 4, FILES)}</li>}
        </ul>
      )}
    </div>
  )
}
```

**File:** `app/src/features/download/ChaptersCard.tsx`

```tsx
import { useId } from "react"
import type { Chapter } from "@/api/downloads"
import { SettingRow } from "@/components/common/SettingRow"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { CHAPTERS, countLabel, formatDuration } from "@/lib/format"

interface ChaptersCardProps {
  chapters: readonly Chapter[]
  split: boolean
  onSplitChange: (split: boolean) => void
}

/** Главы видео и предложение разбить его на треки. */
export function ChaptersCard({ chapters, split, onSplitChange }: ChaptersCardProps) {
  const switchId = useId()
  return (
    <Card>
      <CardHeader>
        <CardTitle>Главы</CardTitle>
        <CardDescription>{countLabel(chapters.length, CHAPTERS)} в видео</CardDescription>
      </CardHeader>
      <CardContent>
        <SettingRow
          title="Разбить на треки по главам"
          description="Номер главы станет номером трека, название видео альбомом"
          htmlFor={switchId}
        >
          <Switch id={switchId} checked={split} onCheckedChange={onSplitChange} />
        </SettingRow>
        <ol className="mt-3 max-h-56 overflow-y-auto rounded-lg bg-muted/50 p-2 text-small">
          {chapters.map((chapter, index) => (
            <li key={`${chapter.start}-${index}`} className="flex gap-3 rounded px-1.5 py-1">
              <span className="w-12 shrink-0 text-muted-foreground tabular-nums">{formatDuration(chapter.start)}</span>
              <span className="min-w-0 truncate">{chapter.title}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  )
}
```

**File:** `app/src/features/download/DownloadBar.tsx`

```tsx
import { ArrowRight, Download, LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

interface DownloadBarProps {
  steps: readonly string[]
  label: string
  busy?: boolean
  disabled?: boolean
  onDownload: () => void
}

/** Закреплённая панель внизу превью: что произойдёт с файлом и кнопка «Скачать». */
export function DownloadBar({ steps, label, busy = false, disabled = false, onDownload }: DownloadBarProps) {
  return (
    <div className="sticky bottom-0 z-10 -mx-8 mt-6 -mb-12 border-t border-border bg-background/85 px-8 py-3 backdrop-blur-md">
      <div className="flex items-center gap-4">
        <ol
          aria-label="Что произойдёт"
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted-foreground"
        >
          {steps.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              {index > 0 && <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />}
              <span className={index === 0 ? "text-foreground" : undefined}>{step}</span>
            </li>
          ))}
        </ol>
        <Button size="lg" disabled={disabled || busy} onClick={onDownload} className="shrink-0">
          {busy ? <LoaderCircle className="animate-spin" /> : <Download />}
          {label}
        </Button>
      </div>
    </div>
  )
}
```

**File:** `app/src/features/download/TrackPreview.tsx`

```tsx
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { previewAudioUrl } from "@/api/client"
import {
  type PredictBody,
  type ProbeResult,
  type TagPatch,
  useCreateJob,
  usePrediction,
} from "@/api/downloads"
import { useSettings } from "@/api/queries"
import { Badge } from "@/components/ui/badge"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { TRACKS, countLabel, formatDuration } from "@/lib/format"
import { SOURCE_LABELS, sourceOf } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { ChaptersCard } from "./ChaptersCard"
import { DownloadBar } from "./DownloadBar"
import { MetadataCard } from "./MetadataCard"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { bestFormat, describeOutcome, downloadSteps, streamLabel } from "./outcome"
import { PredictionCard } from "./PredictionCard"
import { PreviewHeader } from "./PreviewHeader"
import { useDownload } from "./store"
import { type EditableTags, tagPatch, toEditable } from "./tags"

/** Превью одиночного трека: шапка, метаданные, прогноз, главы, опции и «Скачать». */
export function TrackPreview({ probe }: { probe: ProbeResult }) {
  const entry = probe.entries[0]
  const [tags, setTags] = useState<EditableTags>(() => toEditable(entry.tags))
  const [splitChapters, setSplitChapters] = useState(false)
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)

  const patch = tagPatch(entry.tags, tags)
  const patchKey = useDebouncedValue(JSON.stringify(patch ?? {}), 700)
  const predictBody = useMemo<PredictBody>(() => {
    const overrides = JSON.parse(patchKey) as TagPatch
    return {
      probe_id: probe.probe_id,
      entry_ids: [entry.id],
      mode: "tracks",
      format: download.options.format,
      overrides: Object.keys(overrides).length ? { [entry.id]: overrides } : {},
    }
  }, [patchKey, probe.probe_id, entry.id, download.options.format])
  const prediction = usePrediction(predictBody)

  const source = bestFormat(probe.formats)
  const outcome = describeOutcome(download.options, source)
  const extra = splitChapters ? [`разбивка на ${countLabel(probe.chapters.length, TRACKS)} по главам`] : []
  const cover = entry.cover_url ?? probe.cover_url ?? entry.thumbnail ?? probe.thumbnail
  const title = tags.title.trim() || entry.title
  const subtitle = tags.artist.trim() || entry.uploader

  const start = () =>
    createJob.mutate(
      {
        probe_id: probe.probe_id,
        entry_ids: [entry.id],
        mode: "tracks",
        options: { ...download.options, split_chapters: splitChapters },
        overrides: patch ? { [entry.id]: patch } : {},
      },
      {
        onSuccess: (job) => {
          toast.success(`«${job.title}» в очереди`, {
            action: { label: "Открыть очередь", onClick: () => navigate("queue") },
          })
          reset()
        },
        onError: (error) => toast.error(error instanceof Error ? error.message : "Не удалось поставить в очередь"),
      },
    )

  return (
    <div className="animate-rise-in">
      <PreviewHeader
        cover={cover}
        title={title}
        subtitle={subtitle}
        play={{
          id: `preview:${probe.probe_id}:${entry.id}`,
          src: previewAudioUrl(probe.probe_id, entry.id) ?? "",
          title,
          subtitle,
          cover,
        }}
        badges={
          <>
            <Badge variant="secondary">{SOURCE_LABELS[sourceOf(probe.source_url)]}</Badge>
            {entry.duration ? (
              <Badge variant="outline" className="tabular-nums">
                {formatDuration(entry.duration)}
              </Badge>
            ) : null}
            {source && <Badge variant="outline">{streamLabel(source)}</Badge>}
          </>
        }
      />
      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <MetadataCard tags={tags} onChange={setTags} />
        <PredictionCard query={prediction} />
        {probe.chapters.length > 0 && (
          <ChaptersCard chapters={probe.chapters} split={splitChapters} onSplitChange={setSplitChapters} />
        )}
        <OptionsCard state={download} formats={probe.formats} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize, extra)}
        label="Скачать"
        busy={createJob.isPending}
        onDownload={start}
      />
    </div>
  )
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты.

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 7: Commit**

```bash
git add app/src
git commit -m "Add track preview with metadata, prediction, chapters, options and download bar" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Плейлисты, несколько ссылок и экран целиком

**Files:**
- Create: `app/src/features/download/EntryList.tsx`, `app/src/features/download/AlbumCard.tsx`, `app/src/features/download/PlaylistPreview.tsx`, `app/src/features/download/BatchPreview.tsx`, `app/src/features/download/ProbeView.tsx`
- Modify: `app/src/features/download/DownloadPage.tsx` (целиком), `app/package.json` (`@tanstack/react-virtual`)
- Test: `app/src/features/download/PlaylistPreview.test.tsx`, `app/src/features/download/BatchPreview.test.tsx`, `app/src/features/download/DownloadPage.test.tsx`

**Interfaces:**
- Consumes: всё из Task 1-4; `useQueries` из react-query; `useVirtualizer` из `@tanstack/react-virtual`.
- Produces:
  - `EntryList({ entries, selection, onToggle, probeId })` (виртуализированный список, строки 56 px); `AlbumCard({ value, onChange })`; `PlaylistPreview({ probe })`; `BatchPreview({ urls, dropped })`; `ProbeView({ url })`; `DownloadPage` с экранами `home`, `search`, `preview`, `batch`.
  - Тело задания плейлиста: `{ probe_id, entry_ids: отмеченные по порядку, mode, options, album_override: albumPatch(...) | null }`; пакет: одно задание на ссылку с отмеченными по умолчанию треками и режимом `album` для альбомов.

- [ ] **Step 1: Зависимость**

Run: `pnpm add @tanstack/react-virtual` (из `app\`)
Expected: пакет в `dependencies`.

- [ ] **Step 2: Write the failing tests**

**File:** `app/src/features/download/PlaylistPreview.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeEntry, makeJob, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { PlaylistPreview } from "./PlaylistPreview"
import { useDownload } from "./store"

const initial = useDownload.getState()
const tags = makeEntry().tags

const probe = makeProbe({
  probe_id: "pl",
  kind: "playlist",
  is_album: true,
  title: "LP",
  album: { ...tags, title: null, artist: "Band", album: "LP", albumartist: "Band", year: 1999 },
  entries: [
    makeEntry({ id: "a", title: "A", tags: { ...tags, title: "Alpha" } }),
    makeEntry({ id: "b", title: "B", already_downloaded: true, tags: { ...tags, title: "Beta" } }),
    makeEntry({ id: "c", title: "C", available: false, tags: { ...tags, title: "Gamma" } }),
  ],
})

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "preview", url: "https://youtube.com/playlist?list=x" }] }, true)
})

function setup() {
  const api = mockApi({ "POST /api/jobs": () => makeJob(), "POST /api/predict": () => makePrediction() })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<PlaylistPreview probe={probe} />, client)
  return api
}

function jobBody(api: ReturnType<typeof mockApi>) {
  return api.calls.find((call) => call.path === "/api/jobs")?.body
}

describe("PlaylistPreview", () => {
  it("по умолчанию не отмечены скачанные и недоступные", () => {
    setup()
    expect(screen.getByRole("button", { name: "Скачать 1 из 2" })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Beta" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Gamma" })).toBeDisabled()
    expect(screen.getByText("Уже скачано")).toBeInTheDocument()
  })

  it("«Выбрать всё» и режим отдельных треков", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать всё" }))
    expect(screen.getByRole("button", { name: "Скачать 2 из 2" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Отдельные треки" }))
    expect(screen.queryByLabelText("Название альбома")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать 2 из 2" }))
    await vi.waitFor(() => expect(jobBody(api)).toMatchObject({ entry_ids: ["a", "b"], mode: "tracks" }))
    expect(jobBody(api)).toMatchObject({ album_override: null })
  })

  it("правка альбома уходит в album_override", async () => {
    const api = setup()
    const album = screen.getByLabelText("Название альбома")
    await userEvent.clear(album)
    await userEvent.type(album, "LP (Deluxe)")
    await userEvent.click(screen.getByRole("button", { name: "Скачать 1 из 2" }))
    await vi.waitFor(() =>
      expect(jobBody(api)).toMatchObject({
        probe_id: "pl",
        entry_ids: ["a"],
        mode: "album",
        album_override: { album: "LP (Deluxe)" },
      }),
    )
  })

  it("фильтр и «Снять всё» не трогают скрытые треки", async () => {
    setup()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать всё" }))
    await userEvent.type(screen.getByLabelText("Фильтр треков"), "Alpha")
    await userEvent.click(screen.getByRole("button", { name: "Снять всё" }))
    await userEvent.clear(screen.getByLabelText("Фильтр треков"))
    expect(screen.getByRole("button", { name: "Скачать 1 из 2" })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Beta" })).toBeChecked()
  })

  it("проверка в MusicBrainz по кнопке", async () => {
    const api = setup()
    expect(api.calls.some((call) => call.path === "/api/predict")).toBe(false)
    await userEvent.click(screen.getByRole("button", { name: "Проверить в MusicBrainz" }))
    expect(await screen.findByText("Надёжное совпадение", {}, { timeout: 3000 })).toBeInTheDocument()
    expect(api.calls.find((call) => call.path === "/api/predict")?.body).toMatchObject({
      probe_id: "pl",
      entry_ids: ["a"],
      mode: "album",
    })
  })
})
```

**File:** `app/src/features/download/BatchPreview.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeJob, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { BatchPreview } from "./BatchPreview"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()
const urls = ["https://youtu.be/good", "https://youtu.be/bad"]

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "batch", urls, dropped: 0 }] }, true)
})

describe("BatchPreview", () => {
  it("битая ссылка показывает ошибку и не мешает остальным", async () => {
    const api = mockApi({
      "POST /api/probe": ({ body }) => {
        const { url } = body as { url: string }
        if (url.endsWith("bad")) {
          return new Response(
            JSON.stringify({ detail: { code: "unavailable", message: "Видео недоступно", action: null } }),
            { status: 422, headers: { "Content-Type": "application/json" } },
          )
        }
        return makeProbe({ probe_id: "good", title: "Хорошая песня" })
      },
      "POST /api/jobs": () => makeJob(),
    })
    const client = createTestClient()
    client.setQueryData(keys.settings, makeSettings())
    client.setQueryData(keys.presets, PRESETS)
    renderWithProviders(<BatchPreview urls={urls} dropped={0} />, client)
    expect(await screen.findByText("Видео недоступно")).toBeInTheDocument()
    expect(await screen.findByText("Хорошая песня")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать всё (1)" }))
    await vi.waitFor(() => expect(api.calls.filter((call) => call.path === "/api/jobs")).toHaveLength(1))
    expect(api.calls.find((call) => call.path === "/api/jobs")?.body).toMatchObject({
      probe_id: "good",
      entry_ids: ["e1"],
      mode: "tracks",
    })
    await vi.waitFor(() => expect(currentView(useDownload.getState()).kind).toBe("home"))
  })
})
```

**File:** `app/src/features/download/DownloadPage.test.tsx`

```tsx
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { DownloadPage } from "./DownloadPage"
import { useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState(initial, true)
})

function setup(probeRoute: (request: { body: unknown }) => unknown) {
  const api = mockApi({
    "POST /api/probe": probeRoute,
    "POST /api/predict": () => makePrediction(),
    "GET /api/history": () => [],
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<DownloadPage />, client)
  return api
}

describe("DownloadPage", () => {
  it("ссылка из поля открывает превью, «Назад» возвращает домой", async () => {
    const api = setup(() => makeProbe())
    await userEvent.type(screen.getByLabelText("Ссылка или поисковый запрос"), "https://youtu.be/e1{Enter}")
    expect(await screen.findByRole("heading", { name: "Song" })).toBeInTheDocument()
    expect(api.calls.find((call) => call.path === "/api/probe")?.body).toEqual({ url: "https://youtu.be/e1" })
    await userEvent.click(screen.getByRole("button", { name: "Назад" }))
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })

  it("ошибка пробы показывает действие, а не вечный скелетон", async () => {
    setup(
      () =>
        new Response(
          JSON.stringify({
            detail: { code: "sign_in", message: "YouTube просит подтвердить вход", action: "enable_cookies" },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
    )
    await userEvent.type(screen.getByLabelText("Ссылка или поисковый запрос"), "https://youtu.be/private{Enter}")
    expect(await screen.findByRole("alert")).toHaveTextContent("YouTube просит подтвердить вход")
    expect(screen.getByRole("button", { name: "Настроить cookies" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm test`
Expected: FAIL: не находятся `./PlaylistPreview`, `./BatchPreview`; `DownloadPage` ещё заготовка (нет поля ссылки).

- [ ] **Step 4: Список треков и карточка альбома**

**File:** `app/src/features/download/EntryList.tsx`

```tsx
import { useVirtualizer } from "@tanstack/react-virtual"
import { type CSSProperties, useId, useRef } from "react"
import { previewAudioUrl } from "@/api/client"
import type { Entry } from "@/api/downloads"
import { CoverArt } from "@/components/common/CoverArt"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { PlayButton } from "@/features/player/PlayButton"
import { formatDuration } from "@/lib/format"
import { cn } from "@/lib/utils"

const ROW_HEIGHT = 56

interface EntryListProps {
  entries: readonly Entry[]
  selection: ReadonlySet<string>
  onToggle: (id: string) => void
  probeId: string
}

/** Виртуализированный список треков плейлиста: сотни строк без тормозов. */
export function EntryList({ entries, selection, onToggle, probeId }: EntryListProps) {
  const parent = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parent.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    initialRect: { width: 800, height: 520 },
  })

  return (
    <div
      ref={parent}
      role="list"
      aria-label="Треки"
      className="mt-3 max-h-[520px] overflow-y-auto rounded-xl border border-border bg-card"
    >
      <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((row) => {
          const entry = entries[row.index]
          return (
            <EntryRow
              key={entry.id}
              entry={entry}
              position={row.index + 1}
              checked={selection.has(entry.id)}
              onToggle={onToggle}
              probeId={probeId}
              style={{ height: row.size, transform: `translateY(${row.start}px)` }}
            />
          )
        })}
      </div>
    </div>
  )
}

interface EntryRowProps {
  entry: Entry
  position: number
  checked: boolean
  onToggle: (id: string) => void
  probeId: string
  style: CSSProperties
}

function EntryRow({ entry, position, checked, onToggle, probeId, style }: EntryRowProps) {
  const id = useId()
  const title = entry.tags.title ?? entry.title
  const artist = entry.tags.artist ?? entry.uploader
  return (
    <div
      role="listitem"
      style={style}
      className={cn(
        "absolute top-0 left-0 flex w-full items-center gap-3 border-b border-border px-3",
        !entry.available && "opacity-60",
      )}
    >
      <Checkbox
        id={id}
        aria-label={title}
        checked={checked}
        disabled={!entry.available}
        onCheckedChange={() => onToggle(entry.id)}
      />
      <span className="w-6 shrink-0 text-right text-caption text-muted-foreground tabular-nums">
        {entry.index ?? position}
      </span>
      <CoverArt src={entry.thumbnail} className="size-9" />
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block truncate font-medium">{title}</span>
        {artist && <span className="block truncate text-small text-muted-foreground">{artist}</span>}
      </label>
      {entry.already_downloaded && <Badge variant="secondary">Уже скачано</Badge>}
      {!entry.available && (
        <Badge variant="outline" className="text-destructive">
          Недоступно
        </Badge>
      )}
      <span className="w-12 shrink-0 text-right text-small text-muted-foreground tabular-nums">
        {formatDuration(entry.duration)}
      </span>
      {entry.available && (
        <PlayButton
          size="sm"
          track={{
            id: `preview:${probeId}:${entry.id}`,
            src: previewAudioUrl(probeId, entry.id) ?? "",
            title,
            subtitle: artist,
            cover: entry.thumbnail,
          }}
        />
      )}
    </div>
  )
}
```

**File:** `app/src/features/download/AlbumCard.tsx`

```tsx
import type { ChangeEvent } from "react"
import { FormField } from "@/components/common/FormField"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { AlbumFields } from "./tags"

interface AlbumCardProps {
  value: AlbumFields
  onChange: (value: AlbumFields) => void
}

/** Метаданные альбома для режима «Как альбом». */
export function AlbumCard({ value, onChange }: AlbumCardProps) {
  const bind = (key: keyof AlbumFields) => ({
    value: value[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: event.target.value }),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Альбом</CardTitle>
        <CardDescription>Порядок треков даст номера, опознание будет искать один релиз</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <FormField label="Название альбома" className="col-span-2" {...bind("album")} />
        <FormField label="Исполнитель альбома" {...bind("albumartist")} />
        <FormField label="Год" inputMode="numeric" placeholder="1999" {...bind("year")} />
      </CardContent>
    </Card>
  )
}
```

- [ ] **Step 5: Превью плейлиста, пакет ссылок, проба**

**File:** `app/src/features/download/PlaylistPreview.tsx`

```tsx
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { type JobMode, type PredictBody, type ProbeResult, useCreateJob, usePrediction } from "@/api/downloads"
import { useSettings } from "@/api/queries"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { TRACKS, countLabel, formatDuration } from "@/lib/format"
import { SOURCE_LABELS, sourceOf } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { AlbumCard } from "./AlbumCard"
import { DownloadBar } from "./DownloadBar"
import { EntryList } from "./EntryList"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { bestFormat, describeOutcome, downloadSteps } from "./outcome"
import { PredictionCard } from "./PredictionCard"
import { PreviewHeader } from "./PreviewHeader"
import { defaultSelection, filterEntries, selectable, setVisible, toggleEntry, totalDuration } from "./selection"
import { useDownload } from "./store"
import { type AlbumFields, albumFields, albumPatch } from "./tags"

const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

/** Превью плейлиста или альбома: выбор треков, режим, метаданные альбома, прогноз по кнопке. */
export function PlaylistPreview({ probe }: { probe: ProbeResult }) {
  const [selection, setSelection] = useState(() => defaultSelection(probe.entries))
  const [filter, setFilter] = useState("")
  const [mode, setMode] = useState<JobMode>(probe.is_album ? "album" : "tracks")
  const [album, setAlbum] = useState<AlbumFields>(() => albumFields(probe))
  const [checkRequested, setCheckRequested] = useState(false)
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)

  const visible = useMemo(() => filterEntries(probe.entries, filter), [probe.entries, filter])
  const chosen = probe.entries.filter((entry) => selection.has(entry.id)).map((entry) => entry.id)
  const available = selectable(probe.entries).length
  const override = mode === "album" ? albumPatch(probe.album, album) : null

  const bodyKey = useDebouncedValue(
    checkRequested && chosen.length
      ? JSON.stringify({
          probe_id: probe.probe_id,
          entry_ids: chosen,
          mode,
          format: download.options.format,
          album_override: override,
        })
      : "",
    700,
  )
  const predictBody = useMemo(() => (bodyKey ? (JSON.parse(bodyKey) as PredictBody) : null), [bodyKey])
  const prediction = usePrediction(predictBody)
  const outcome = describeOutcome(download.options, bestFormat(probe.formats))

  const start = () =>
    createJob.mutate(
      { probe_id: probe.probe_id, entry_ids: chosen, mode, options: download.options, album_override: override },
      {
        onSuccess: (job) => {
          toast.success(`«${job.title}» в очереди: ${countLabel(chosen.length, TRACKS)}`, {
            action: { label: "Открыть очередь", onClick: () => navigate("queue") },
          })
          reset()
        },
        onError: (error) => toast.error(error instanceof Error ? error.message : "Не удалось поставить в очередь"),
      },
    )

  return (
    <div className="animate-rise-in">
      <PreviewHeader
        size="md"
        cover={probe.cover_url ?? probe.thumbnail}
        title={probe.title}
        subtitle={probe.album?.albumartist ?? probe.uploader}
        badges={
          <>
            <Badge variant="secondary">{probe.is_album ? "Альбом" : "Плейлист"}</Badge>
            <Badge variant="outline">{countLabel(probe.entries.length, TRACKS)}</Badge>
            <Badge variant="outline" className="tabular-nums">
              {formatDuration(probe.duration_total ?? totalDuration(probe.entries))}
            </Badge>
            <Badge variant="outline">{SOURCE_LABELS[sourceOf(probe.source_url)]}</Badge>
          </>
        }
      />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Фильтр треков"
          placeholder="Фильтр по названию или исполнителю"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="w-72"
        />
        <Button variant="ghost" size="sm" onClick={() => setSelection(setVisible(selection, visible, true))}>
          Выбрать всё
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setSelection(setVisible(selection, visible, false))}>
          Снять всё
        </Button>
        <div className="flex-1" />
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Режим загрузки"
          value={mode}
          onValueChange={(value) => value && setMode(value as JobMode)}
        >
          <ToggleGroupItem value="album" className={SELECTED}>
            Как альбом
          </ToggleGroupItem>
          <ToggleGroupItem value="tracks" className={SELECTED}>
            Отдельные треки
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <EntryList
        entries={visible}
        selection={selection}
        onToggle={(id) => setSelection(toggleEntry(selection, id))}
        probeId={probe.probe_id}
      />
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        {mode === "album" && <AlbumCard value={album} onChange={setAlbum} />}
        <PredictionCard
          query={prediction}
          idle={!checkRequested}
          action={
            <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => setCheckRequested(true)}>
              Проверить в MusicBrainz
            </Button>
          }
        />
        <OptionsCard state={download} formats={probe.formats} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize, mode === "album" ? ["одним альбомом"] : [])}
        label={`Скачать ${chosen.length} из ${available}`}
        disabled={!chosen.length}
        busy={createJob.isPending}
        onDownload={start}
      />
    </div>
  )
}
```

**File:** `app/src/features/download/BatchPreview.tsx`

```tsx
import { type UseQueryResult, useQueries } from "@tanstack/react-query"
import { CircleCheck } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { type ProbeResult, probeQuery, useCreateJob } from "@/api/downloads"
import { useBackendReady, useSettings } from "@/api/queries"
import { CoverArt } from "@/components/common/CoverArt"
import { PageHeader } from "@/components/common/PageHeader"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { JOBS, TRACKS, countLabel, formatDuration } from "@/lib/format"
import { displayUrl } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { DownloadBar } from "./DownloadBar"
import { OptionsCard } from "./OptionsCard"
import { useDownloadOptions } from "./options"
import { describeOutcome, downloadSteps } from "./outcome"
import { defaultSelection } from "./selection"
import { MAX_BATCH, useDownload } from "./store"

interface BatchPreviewProps {
  urls: string[]
  dropped: number
}

/** Несколько ссылок сразу: каждая пробуется отдельно, битые не мешают остальным. */
export function BatchPreview({ urls, dropped }: BatchPreviewProps) {
  const ready = useBackendReady()
  const probes = useQueries({ queries: urls.map((url) => probeQuery(url, ready)) })
  const download = useDownloadOptions()
  const autoOrganize = useSettings().data?.organize.auto_organize ?? true
  const createJob = useCreateJob()
  const reset = useDownload((state) => state.reset)
  const navigate = useNavigation((state) => state.navigate)
  const [busy, setBusy] = useState(false)

  const plans = probes
    .flatMap((query) => (query.data ? [query.data] : []))
    .map((probe) => ({ probe, entryIds: [...defaultSelection(probe.entries)] }))
    .filter((plan) => plan.entryIds.length > 0)
  const outcome = describeOutcome(download.options, null)

  const start = async () => {
    setBusy(true)
    let created = 0
    for (const { probe, entryIds } of plans) {
      try {
        await createJob.mutateAsync({
          probe_id: probe.probe_id,
          entry_ids: entryIds,
          mode: probe.is_album ? "album" : "tracks",
          options: download.options,
        })
        created += 1
      } catch (error) {
        toast.error(`«${probe.title}»: ${error instanceof Error ? error.message : "не поставлено в очередь"}`)
      }
    }
    setBusy(false)
    if (created) {
      toast.success(`В очереди ${countLabel(created, JOBS)}`, {
        action: { label: "Открыть очередь", onClick: () => navigate("queue") },
      })
      reset()
    }
  }

  return (
    <div className="animate-rise-in">
      <PageHeader title="Несколько ссылок" description="Каждая ссылка станет отдельным заданием с общими опциями." />
      {dropped > 0 && (
        <p className="mb-3 text-small text-warning">
          Открыты первые {MAX_BATCH} ссылок, ещё {dropped} пропущено: добавьте их следующим заходом.
        </p>
      )}
      <ul className="overflow-hidden rounded-xl border border-border bg-card">
        {urls.map((url, index) => (
          <BatchRow key={url} url={url} query={probes[index]} />
        ))}
      </ul>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
        <OptionsCard state={download} formats={[]} />
      </div>
      <DownloadBar
        steps={downloadSteps(outcome.text, autoOrganize)}
        label={`Скачать всё (${plans.length})`}
        disabled={!plans.length}
        busy={busy}
        onDownload={() => void start()}
      />
    </div>
  )
}

function BatchRow({ url, query }: { url: string; query: UseQueryResult<ProbeResult> }) {
  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
      {query.isPending ? (
        <>
          <Skeleton className="size-11 rounded-md" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <p className="truncate text-caption text-muted-foreground">{displayUrl(url)}</p>
          </div>
        </>
      ) : query.isError ? (
        <>
          <CoverArt className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-small text-muted-foreground">{displayUrl(url)}</p>
            <p role="alert" className="truncate text-small text-destructive">
              {query.error instanceof Error ? query.error.message : "Не открылось"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            Повторить
          </Button>
        </>
      ) : (
        <BatchReady probe={query.data} />
      )}
    </li>
  )
}

function BatchReady({ probe }: { probe: ProbeResult }) {
  const fresh = defaultSelection(probe.entries).size
  const info =
    probe.kind === "single"
      ? `Трек, ${formatDuration(probe.entries[0]?.duration)}`
      : `${probe.is_album ? "Альбом" : "Плейлист"}, ${countLabel(probe.entries.length, TRACKS)}`
  return (
    <>
      <CoverArt src={probe.cover_url ?? probe.thumbnail} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{probe.title}</p>
        <p className="truncate text-small text-muted-foreground">
          {info}
          {fresh === 0 ? ", всё уже скачано" : ""}
        </p>
      </div>
      <CircleCheck className="size-4 shrink-0 text-success" aria-label="Готово к загрузке" />
    </>
  )
}
```

**File:** `app/src/features/download/ProbeView.tsx`

```tsx
import { useProbe } from "@/api/downloads"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { PlaylistPreview } from "./PlaylistPreview"
import { PreviewSkeleton } from "./PreviewSkeleton"
import { TrackPreview } from "./TrackPreview"

/** Проба ссылки: скелетон дольше 300 мс, ошибка с действием, превью трека или плейлиста. */
export function ProbeView({ url }: { url: string }) {
  const probe = useProbe(url)
  const slow = useDelayedFlag(probe.isPending, 300)
  if (probe.isPending) return slow ? <PreviewSkeleton /> : null
  if (probe.isError) return <ErrorNotice error={probe.error} onRetry={() => void probe.refetch()} />
  const data = probe.data
  return data.kind === "single" ? (
    <TrackPreview key={data.probe_id} probe={data} />
  ) : (
    <PlaylistPreview key={data.probe_id} probe={data} />
  )
}
```

**File:** `app/src/features/download/DownloadPage.tsx`

```tsx
import { ArrowLeft } from "lucide-react"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Button } from "@/components/ui/button"
import { BatchPreview } from "./BatchPreview"
import { ClipboardHint } from "./ClipboardHint"
import { LinkInput } from "./LinkInput"
import { ProbeView } from "./ProbeView"
import { RecentDownloads } from "./RecentDownloads"
import { SearchResults } from "./SearchResults"
import { SourceChips } from "./SourceChips"
import { type DownloadView, currentView, useDownload } from "./store"

/** Экран «Загрузка»: поле ссылки и запроса, затем поиск, превью или пакет ссылок. */
export function DownloadPage() {
  const view = useDownload(currentView)
  return (
    <Page width={view.kind === "home" ? "default" : "wide"}>
      {view.kind === "home" ? <HomeView /> : <FlowView view={view} />}
    </Page>
  )
}

function HomeView() {
  return (
    <div className="animate-rise-in">
      <PageHeader
        title="Загрузка"
        description="Вставьте ссылку или найдите трек: превью, формат и аккуратный файл в библиотеке."
      />
      <LinkInput autoFocus />
      <ClipboardHint />
      <SourceChips />
      <RecentDownloads />
    </div>
  )
}

function FlowView({ view }: { view: Exclude<DownloadView, { kind: "home" }> }) {
  const back = useDownload((state) => state.back)
  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label="Назад" title="Назад" onClick={back}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <LinkInput compact />
        </div>
      </div>
      {view.kind === "search" && <SearchResults query={view.query} />}
      {view.kind === "preview" && <ProbeView key={view.url} url={view.url} />}
      {view.kind === "batch" && <BatchPreview key={view.urls.join(" ")} urls={view.urls} dropped={view.dropped} />}
    </div>
  )
}
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS, все тесты фронтенда.

Run: `pnpm build` и `pnpm lint`
Expected: без ошибок.

- [ ] **Step 7: Проверка в браузерной панели против живого бэкенда**

Запустить `backend-dev` и `app-dev` (`preview_start`), задать библиотеку для разработческих данных: `PUT http://127.0.0.1:8765/api/settings` с `{"library": {"root": "<корень репозитория>\\.dev-data\\Music"}}` и заголовком `Authorization: Bearer devtoken` (папка создаётся бэкендом). Открыть `http://localhost:1420`. Проверить:
- главный экран: поле, чипы источников, при пустой истории ленты нет;
- запрос «Rick Astley» показывает песни YouTube Music с обложками; переключение на «Альбомы» ищет альбомы; клик открывает превью;
- превью трека `https://www.youtube.com/watch?v=dQw4w9WgXcQ`: размытая обложка за шапкой, бейджи, кнопка «Слушать» играет превью, мини-плеер в меню, пробел ставит паузу; «Как будет сохранено» показывает релиз и путь; смена формата меняет сводку внизу;
- «Скачать»: тост «в очереди», возврат на главный экран, после загрузки трек появляется в «Недавних загрузках»;
- ссылка на альбом YouTube Music открывает превью альбома с режимом «Как альбом» и счётчиком «Скачать N из M»;
- несколько ссылок через Shift+Enter открывают пакет;
- консоль без ошибок; снимки в тёмной и светлой теме (если панель скрыта, снимки через headless Edge, как в плане 3a).

Найденные расхождения исправляются в этом же шаге с тестом, повторяется `pnpm test`.

- [ ] **Step 8: Commit**

```bash
git add app/package.json app/pnpm-lock.yaml app/src
git commit -m "Add playlist and batch previews and assemble the download screen" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- `pnpm test`, `pnpm build`, `pnpm lint` (из `app\`): зелёные.
- Тесты бэкенда не затронуты, но после изменения схемы (её нет в этом плане) нужен `pnpm gen:api`.
- Поиск длинного тире по изменённым файлам ничего не находит.
- Проверка в браузере (Task 5) пройдена.
