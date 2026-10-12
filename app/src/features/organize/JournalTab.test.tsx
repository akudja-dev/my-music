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

  it("подтверждение отката закрывается сразу, пока прогон отменяется", async () => {
    let finish: (value: unknown) => void = () => {}
    mockApi({
      "GET /api/organize/journals": () => JOURNALS,
      "GET /api/organize/journals/run-2.jsonl": () => DETAIL,
      "POST /api/organize/journals/run-2.jsonl/undo": ({ body }) =>
        (body as { dry_run: boolean }).dry_run
          ? { moves: 3, tags: 3, covers: 1, dirs: 1, errors: 0 }
          : new Promise((resolve) => {
              finish = resolve
            }),
    })
    renderWithProviders(<JournalTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Отменить прогон" }))
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Отменить прогон" }))
    await vi.waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
    expect(screen.getByRole("button", { name: "Отменить прогон" })).toBeDisabled()
    finish({ moves: 3, tags: 3, covers: 1, dirs: 1, errors: 2 })
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Прогон отменён, не получилось: 2"))
  })

  it("пустой журнал ведёт к разбору папки", async () => {
    mockApi({ "GET /api/organize/journals": () => [] })
    renderWithProviders(<JournalTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Разобрать папку" }))
    expect(useNavigation.getState().tabs.organize).toBe("runs")
  })
})
