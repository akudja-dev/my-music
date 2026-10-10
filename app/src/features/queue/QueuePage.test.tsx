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
