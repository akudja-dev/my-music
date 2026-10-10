import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"
import { makeDecision, makeJob } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { Sidebar } from "./Sidebar"

const initial = useNavigation.getState()

function renderSidebar() {
  const client = createTestClient()
  client.setQueryData(keys.activeJobs, [makeJob({ id: "a", state: "running" }), makeJob({ id: "b", state: "queued" })])
  client.setQueryData(keys.decisions, [
    makeDecision({ group_id: "g1" }),
    makeDecision({ group_id: "g2" }),
    makeDecision({ group_id: "g3" }),
  ])
  return renderWithProviders(<Sidebar />, client)
}

beforeEach(() => {
  useNavigation.setState(initial, true)
})

describe("Sidebar", () => {
  it("показывает счётчики очереди и решений", () => {
    renderSidebar()
    expect(screen.getByRole("button", { name: "Очередь: 2" })).toHaveTextContent("2")
    expect(screen.getByRole("button", { name: "Организация: 3" })).toHaveTextContent("3")
  })

  it("переключает раздел и отмечает текущий", async () => {
    renderSidebar()
    await userEvent.click(screen.getByRole("button", { name: "Организация: 3" }))
    expect(useNavigation.getState().section).toBe("organize")
    expect(screen.getByRole("button", { name: "Организация: 3" })).toHaveAttribute("aria-current", "page")
  })

  it("свёрнутое меню прячет подписи, но не имена кнопок", () => {
    useNavigation.setState({ sidebarCollapsed: true })
    renderSidebar()
    expect(screen.queryByText("Загрузка")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Загрузка" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Очередь: 2" })).toBeInTheDocument()
  })
})
