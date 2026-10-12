import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { type Run, useRun } from "@/api/runs"
import { mockApi } from "@/test/api"
import { makeCandidate, makeGroup, makeGroupFile, makePlan, makeRun, makeSettings, makeTrackPlan } from "@/test/fixtures"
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

  it("подтверждение закрывается сразу, пока план применяется", async () => {
    let finish: (value: unknown) => void = () => {}
    setup(makeRun({ state: "ready", groups: GROUPS }), {
      "POST /api/organize/runs/run1/apply": () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    })
    await userEvent.click(screen.getByRole("button", { name: "Применить выбранное (2 файла)" }))
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Применить" }))
    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(screen.getByRole("button", { name: "Применить выбранное (2 файла)" })).toBeDisabled()
    finish({
      journal: "run-9.jsonl",
      applied: ["a"],
      missing: [],
      files_moved: 5,
      files_tagged: 2,
      covers_embedded: 1,
      cancelled: false,
    })
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Применено: 1 группа, перемещено 5 файлов", expect.anything()),
    )
  })

  it("длинное название релиза не распирает кнопку выбора", async () => {
    const title = 'Progression Sessions 6 (Live in America) [Original 12" Version]'
    const group = makeGroup({
      group_id: "b",
      applicable: false,
      alternatives: [makeCandidate({ release_id: "r1", title })],
    })
    setup(makeRun({ state: "ready", groups: [group] }))
    await userEvent.click(screen.getByRole("button", { name: "Выбрать релиз" }))
    const button = await screen.findByRole("button", { name: `Выбрать «${title}»` })
    expect(button).toHaveAttribute("title", `Выбрать «${title}»`)
    expect(button).toHaveClass("min-w-0", "shrink")
    expect(button).not.toHaveClass("shrink-0")
    expect(button.querySelector(".truncate")).toHaveTextContent(`Выбрать «${title}»`)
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

  it("неопознанной группе можно указать релиз или принять её как есть", async () => {
    const lost = makeGroup({
      group_id: "d",
      status: "unsorted",
      title: "исполнитель неизвестен - Scratch",
      reason: "релиз не найден",
      alternatives: [],
      applicable: false,
      plan: null,
    })
    const api = setup(makeRun({ state: "ready", groups: [lost] }), {
      "POST /api/organize/runs/run1/resolve": () =>
        makeGroup({ group_id: "d", status: "accepted", applicable: true, plan: makePlan() }),
    })
    await userEvent.click(screen.getByRole("button", { name: "Указать релиз" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("list", { name: "Файлы группы" })).toBeInTheDocument()
    expect(within(dialog).getByLabelText("Ссылка на релиз MusicBrainz")).toBeInTheDocument()
    expect(within(dialog).queryByRole("button", { name: /^Выбрать/ })).not.toBeInTheDocument()
    expect(within(dialog).getByRole("button", { name: "Закрыть" })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Принять как есть" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.path.endsWith("/resolve"))?.body).toEqual({ kind: "accept", group_id: "d" }),
    )
  })

  it("как есть нельзя принять файлы без исполнителя или названия", async () => {
    const bare = makeGroup({
      group_id: "e",
      status: "ask",
      files: [makeGroupFile(), makeGroupFile({ path: "C:\\Old\\x.mp3", name: "x.mp3", artist: null })],
    })
    setup(makeRun({ state: "ready", groups: [bare] }))
    await userEvent.click(screen.getByRole("button", { name: "Выбрать релиз" }))
    const dialog = await screen.findByRole("dialog")
    expect(within(dialog).getByRole("button", { name: "Принять как есть" })).toBeDisabled()
    expect(within(dialog).getByLabelText("Или ссылка на релиз MusicBrainz")).toBeInTheDocument()
  })

  it("фильтр остаётся на месте, когда его группы закончились", async () => {
    mockApi({
      "POST /api/organize/runs/run1/resolve": () =>
        makeGroup({ group_id: "b", status: "chosen", title: "Band - Doubt", applicable: true, plan: makePlan() }),
    })
    const client = createTestClient()
    client.setQueryData(keys.settings, makeSettings())
    client.setQueryData(keys.run("run1"), makeRun({ state: "ready", groups: GROUPS }))
    function Live() {
      const run = useRun("run1").data
      return run ? <RunPlan run={run} canApply /> : null
    }
    renderWithProviders(<Live />, client)
    await userEvent.click(screen.getByRole("radio", { name: "Спорно: 1" }))
    await userEvent.click(screen.getByRole("button", { name: "Выбрать релиз" }))
    await userEvent.click(await screen.findByRole("button", { name: "Выбрать «Album»" }))
    expect(await screen.findByRole("radio", { name: "Спорно: 0" })).toBeChecked()
    expect(screen.getByText("В этом фильтре групп не осталось")).toBeInTheDocument()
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
