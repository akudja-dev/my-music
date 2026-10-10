import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { useOrganizer } from "@/stores/organizer"
import { mockApi } from "@/test/api"
import { makeDecision, makeGroup, makeInboxFile, makeSettings } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { OrganizePage } from "./OrganizePage"

const initialNavigation = useNavigation.getState()
const idleOrganizer = useOrganizer.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
  useOrganizer.setState(idleOrganizer, true)
})

describe("OrganizePage", () => {
  it("вкладки со счётчиками, выбор запоминается, видно, чем занят организатор", async () => {
    mockApi({
      "GET /api/organize/decisions": () => [makeDecision()],
      "GET /api/organize/decisions/g1": () => makeGroup(),
      "GET /api/organize/inbox": () => [makeInboxFile(), makeInboxFile({ path: "C:\\in\\b.opus", name: "b.opus" })],
      "GET /api/settings": () => makeSettings(),
    })
    useOrganizer.getState().setBusy({ busy: true, task: "Опознаю входящие", queued: 1 })
    useOrganizer
      .getState()
      .setProgress({ task: "Входящие", stage: "identify", current: 2, total: 5, message: "Band - Song" })
    renderWithProviders(<OrganizePage />)
    await vi.waitFor(() => expect(screen.getByRole("tab", { name: /Требует решения/ })).toHaveTextContent("1"))
    await vi.waitFor(() => expect(screen.getByRole("tab", { name: /Входящие/ })).toHaveTextContent("2"))
    const status = screen.getByRole("status")
    expect(status).toHaveTextContent("Опознаю входящие")
    expect(status).toHaveTextContent("Band - Song")
    expect(status).toHaveTextContent("2 из 5")
    expect(status).toHaveTextContent("ещё 1 в очереди")
    await userEvent.click(screen.getByRole("tab", { name: /Входящие/ }))
    expect(useNavigation.getState().tabs.organize).toBe("inbox")
    expect(await screen.findByRole("checkbox", { name: "Выбрать все" })).toBeInTheDocument()
  })

  it("свободный организатор не показывает статус", () => {
    mockApi({ "GET /api/organize/decisions": () => [], "GET /api/organize/inbox": () => [] })
    renderWithProviders(<OrganizePage />)
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
  })
})
