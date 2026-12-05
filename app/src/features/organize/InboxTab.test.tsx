import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeInboxFile } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { InboxTab } from "./InboxTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const RELEASE = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
const initialNavigation = useNavigation.getState()
const FILES = [
  makeInboxFile({ path: "C:\\in\\a.opus", name: "a.opus", title: "Song A", artist: "Band" }),
  makeInboxFile({ path: "C:\\in\\b.opus", name: "b.opus", title: null, artist: null, note: null, duration: 0 }),
  makeInboxFile({ path: "C:\\in\\c.opus", name: "c.opus", title: "Song C", note: "требует решения", pending_decision: "g1" }),
]

function sent(api: ReturnType<typeof mockApi>, path: string) {
  return api.calls.find((call) => call.path === path)?.body
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("InboxTab", () => {
  it("причины, выбор, без тегов принять нельзя, опознание по отпечатку", async () => {
    const api = mockApi({
      "GET /api/organize/inbox": () => FILES,
      "POST /api/organize/inbox/reidentify": () => ({ queued: true }),
    })
    renderWithProviders(<InboxTab />)
    expect(await screen.findByText("Song A")).toBeInTheDocument()
    expect(screen.getByText("Релиз не найден")).toBeInTheDocument()
    expect(screen.getByText("-:--")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("checkbox", { name: "Выбрать: Song A" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Выбрать: b.opus" }))
    expect(screen.getByText("Выбрано: 2")).toBeInTheDocument()
    const accept = screen.getByRole("button", { name: "Принять как есть" })
    expect(accept).toBeDisabled()
    expect(accept).toHaveAccessibleDescription(
      "Принять как есть можно, когда у каждого выбранного файла есть исполнитель и название",
    )
    await userEvent.click(screen.getByRole("button", { name: "По отпечатку" }))
    await vi.waitFor(() =>
      expect(sent(api, "/api/organize/inbox/reidentify")).toEqual({
        paths: ["C:\\in\\a.opus", "C:\\in\\b.opus"],
        mode: "fingerprint_only",
      }),
    )
    await vi.waitFor(() => expect(screen.queryByText("Выбрано: 2")).not.toBeInTheDocument())
  })

  it("файл, ждущий решения, ведёт к нему; поиск сужает список", async () => {
    mockApi({ "GET /api/organize/inbox": () => FILES })
    renderWithProviders(<InboxTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Требует решения" }))
    expect(useNavigation.getState()).toMatchObject({ section: "organize", tabs: { organize: "decisions" } })
    await userEvent.type(screen.getByRole("searchbox", { name: "Поиск во входящих" }), "song c")
    // Поиск с задержкой: список сужается, когда ввод перестал меняться.
    await vi.waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(1))
    expect(screen.getByText("Найдено: 1 из 3")).toBeInTheDocument()
  })

  it("указать релиз из меню строки: тост с откатом", async () => {
    const api = mockApi({
      "GET /api/organize/inbox": () => FILES,
      "POST /api/organize/inbox/assign": () => ({ journal: "run-2.jsonl", moved: 1, errors: [] }),
    })
    renderWithProviders(<InboxTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Действия: Song A" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Указать релиз..." }))
    await userEvent.type(await screen.findByLabelText("Ссылка или ID релиза"), `${RELEASE}{Enter}`)
    await vi.waitFor(() =>
      expect(sent(api, "/api/organize/inbox/assign")).toEqual({ paths: ["C:\\in\\a.opus"], release: RELEASE }),
    )
    await vi.waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "По указанному релизу: 1 файл в библиотеке",
        expect.objectContaining({ action: expect.objectContaining({ label: "Отменить" }) }),
      ),
    )
  })

  it("в корзину только после подтверждения", async () => {
    const api = mockApi({
      "GET /api/organize/inbox": () => FILES,
      "POST /api/organize/inbox/trash": () => ({ trashed: 1 }),
    })
    renderWithProviders(<InboxTab />)
    await userEvent.click(await screen.findByRole("button", { name: "Действия: Song A" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "В корзину" }))
    const dialog = await screen.findByRole("alertdialog")
    expect(sent(api, "/api/organize/inbox/trash")).toBeUndefined()
    await userEvent.click(within(dialog).getByRole("button", { name: "В корзину" }))
    await vi.waitFor(() => expect(sent(api, "/api/organize/inbox/trash")).toEqual({ paths: ["C:\\in\\a.opus"] }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("В корзине: 1 файл"))
  })
})
