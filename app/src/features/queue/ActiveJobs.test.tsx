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

  it("сводка не обещает «Всё скачано», когда есть ошибки", async () => {
    mockApi({
      "GET /api/jobs": () => [
        makeJob({ id: "a", state: "partial", organize_state: "in_inbox", title: "Частично" }),
        makeJob({ id: "b", state: "done", organize_state: "done", title: "Завершено" }),
      ],
    })
    renderWithProviders(<ActiveJobs />)
    expect(await screen.findByText("С ошибками: 1 задание")).toBeInTheDocument()
    expect(screen.queryByText("Всё скачано")).not.toBeInTheDocument()
  })
})
