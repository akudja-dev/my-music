import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeDecision, makeGroup, makeSettings } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { DecisionsTab } from "./DecisionsTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const RELEASE = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"
const TITLES: Record<string, string> = { g1: "Band - Album", g2: "Other - Record" }
const initialNavigation = useNavigation.getState()

function setup(groups = ["g1", "g2"]) {
  const routes: Parameters<typeof mockApi>[0] = {
    "GET /api/organize/decisions": () => groups.map((id) => makeDecision({ group_id: id, title: TITLES[id] })),
    "GET /api/settings": () => makeSettings(),
    "POST /api/organize/journals/run-1.jsonl/undo": () => ({ moves: 1, tags: 1, covers: 0, dirs: 0, errors: 0 }),
  }
  for (const id of groups) {
    routes[`GET /api/organize/decisions/${id}`] = () => makeGroup({ group_id: id, title: TITLES[id] })
    routes[`POST /api/organize/decisions/${id}/resolve`] = () => ({
      group: makeGroup({ group_id: id, status: "chosen", applied: true }),
      journal: "run-1.jsonl",
    })
  }
  const api = mockApi(routes)
  renderWithProviders(<DecisionsTab />)
  return api
}

function resolveCall(api: ReturnType<typeof mockApi>) {
  return api.calls.find((call) => call.path.endsWith("/resolve"))
}

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("DecisionsTab", () => {
  it("2 выбирает второго кандидата, Enter применяет, «Отменить» откатывает, выбор идёт дальше", async () => {
    const api = setup()
    expect(await screen.findByText("Album (Deluxe)")).toBeInTheDocument()
    await userEvent.keyboard("2")
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent("Album (Deluxe)")
    expect(screen.getByRole("heading", { name: "Сопоставление с «Album (Deluxe)»" })).toBeInTheDocument()
    await userEvent.keyboard("{Enter}")
    await vi.waitFor(() => expect(resolveCall(api)?.body).toEqual({ kind: "release", value: "r2" }))
    expect(await screen.findByRole("heading", { name: "Other - Record" })).toBeInTheDocument()
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalled())
    const [message, options] = vi.mocked(toast.success).mock.calls[0]
    expect(message).toBe("«Band - Album» в библиотеке как «Album (Deluxe)»")
    const undo = options?.action as unknown as { onClick: () => void } | undefined
    expect(undo).toBeDefined()
    undo?.onClick()
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.path === "/api/organize/journals/run-1.jsonl/undo")).toBe(true),
    )
  })

  it("стрелки переходят между группами, S пропускает", async () => {
    const api = setup()
    await screen.findByText("Album (Deluxe)")
    await userEvent.keyboard("{ArrowDown}")
    expect(await screen.findByRole("heading", { name: "Other - Record" })).toBeInTheDocument()
    await userEvent.keyboard("{ArrowUp}")
    expect(await screen.findByRole("heading", { name: "Band - Album" })).toBeInTheDocument()
    await userEvent.keyboard("s")
    await vi.waitFor(() => expect(resolveCall(api)?.body).toEqual({ kind: "skip" }))
  })

  it("в поле релиза цифры и S печатаются, Enter отправляет ссылку", async () => {
    const api = setup()
    await screen.findByText("Album (Deluxe)")
    await userEvent.click(screen.getByRole("button", { name: "Указать релиз..." }))
    const input = screen.getByLabelText("Ссылка или ID релиза")
    await userEvent.type(input, "2s")
    expect(input).toHaveValue("2s")
    expect(resolveCall(api)).toBeUndefined()
    await userEvent.clear(input)
    await userEvent.type(input, `https://musicbrainz.org/release/${RELEASE}{Enter}`)
    await vi.waitFor(() => expect(resolveCall(api)?.body).toEqual({ kind: "musicbrainz", value: RELEASE }))
  })

  it("заголовок панели совпадает с названием в списке", async () => {
    mockApi({
      "GET /api/organize/decisions": () => [makeDecision({ title: "Band - Song" })],
      "GET /api/organize/decisions/g1": () => makeGroup({ title: "Band - Folder Guess" }),
      "GET /api/settings": () => makeSettings(),
    })
    renderWithProviders(<DecisionsTab />)
    expect(await screen.findByRole("heading", { name: "Band - Song" })).toBeInTheDocument()
  })

  it("после последнего решения пустое состояние без ошибки", async () => {
    setup(["g1"])
    await screen.findByText("Album (Deluxe)")
    await userEvent.keyboard("s")
    expect(await screen.findByText("Решать нечего")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
