import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeItem, makeJob } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { JobCard } from "./JobCard"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

function setup(job: Job) {
  const api = mockApi({
    "POST /api/jobs/j1/pause": () => ({ ...job, state: "paused" }),
    "POST /api/jobs/j1/retry": () => ({ ...job, state: "queued" }),
    "DELETE /api/jobs/j1": () => undefined,
  })
  const client = createTestClient()
  client.setQueryData(keys.jobs, [job])
  renderWithProviders(<JobCard job={job} />, client)
  return { api, client }
}

describe("JobCard", () => {
  it("идущий плейлист: статус, скорость, время, треки раскрываются", async () => {
    const items = [
      makeItem({ id: "a", idx: 0, state: "done", progress: 1, final_path: "C:\\lib\\a.opus" }),
      makeItem({ id: "b", idx: 1, state: "downloading", progress: 0.5, speed: 1024, eta: 30 }),
      makeItem({ id: "c", idx: 2, state: "downloading", progress: 0.2, speed: 512, eta: 90 }),
    ]
    setup(
      makeJob({
        state: "running",
        kind: "playlist",
        mode: "album",
        items,
        counts: { total: 3, done: 1, failed: 0, active: 2, queued: 0 },
      }),
    )
    expect(screen.getByText("Загрузка: 1 из 3")).toBeInTheDocument()
    expect(screen.getByText(/^1,5.КБ\/с$/)).toBeInTheDocument()
    expect(screen.getByText("осталось 1:30")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Треки (3)" }))
    expect(screen.getAllByRole("listitem")).toHaveLength(3)
    expect(screen.getByText("В библиотеке")).toBeInTheDocument()
  })

  it("пауза отправляет команду и обновляет кэш", async () => {
    const { api, client } = setup(makeJob({ state: "running" }))
    await userEvent.click(screen.getByRole("button", { name: "Пауза" }))
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.method === "POST" && call.path === "/api/jobs/j1/pause")).toBe(true),
    )
    await vi.waitFor(() => expect(client.getQueryData<Job[]>(keys.jobs)?.[0].state).toBe("paused"))
  })

  it("ошибка трека с действием и повтором", async () => {
    const error = { code: "sign_in", message: "YouTube просит войти", action: "enable_cookies" }
    const { api } = setup(makeJob({ state: "failed", items: [makeItem({ state: "failed", error })] }))
    const alert = screen.getByRole("alert")
    expect(alert).toHaveTextContent("YouTube просит войти")
    await userEvent.click(within(alert).getByRole("button", { name: "Повторить" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/jobs/j1/retry")).toBe(true))
    await userEvent.click(within(alert).getByRole("button", { name: "Настроить cookies" }))
    expect(useNavigation.getState()).toMatchObject({ section: "settings", tabs: { settings: "download" } })
  })

  it("требует решения ведёт в организацию", async () => {
    setup(makeJob({ state: "done", organize_state: "needs_decision" }))
    await userEvent.click(screen.getByRole("button", { name: "Перейти к решению" }))
    expect(useNavigation.getState()).toMatchObject({ section: "organize", tabs: { organize: "decisions" } })
  })

  it("готовое задание убирается из списка", async () => {
    const { api, client } = setup(makeJob({ state: "done", organize_state: "done" }))
    expect(screen.queryByRole("button", { name: "Пауза" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Убрать из списка" }))
    await vi.waitFor(() => expect(client.getQueryData<Job[]>(keys.jobs)).toEqual([]))
    expect(api.calls.at(-1)).toMatchObject({ method: "DELETE", path: "/api/jobs/j1" })
  })
})
