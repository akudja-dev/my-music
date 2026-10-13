import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { upsertGroup } from "@/api/runs"
import type { Run } from "@/api/runs"
import { useCurrentRun } from "@/stores/currentRun"
import { mockApi } from "@/test/api"
import { makeGroup, makePlan, makeRun, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { FolderTab } from "./FolderTab"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }))

const initialRun = useCurrentRun.getState()
const AUTO = makeGroup({ group_id: "a", status: "auto", title: "Pink Floyd - Animals", applicable: true, plan: makePlan() })

function render(routes: Parameters<typeof mockApi>[0]) {
  const api = mockApi(routes)
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  renderWithProviders(<FolderTab />, client)
  return { api, client }
}

beforeEach(() => {
  useCurrentRun.setState(initialRun, true)
})

describe("FolderTab", () => {
  it("без разборов настройка; начатый разбор показывает ход, группы приходят по мере готовности", async () => {
    const { client } = render({
      "GET /api/organize/runs": () => [],
      "POST /api/organize/runs": () => makeRun({ id: "run1", root: "C:\\Music" }),
    })
    await userEvent.click(await screen.findByRole("button", { name: "Начать разбор" }))
    expect(await screen.findByRole("region", { name: "Ход разбора" })).toBeInTheDocument()
    expect(screen.getByText("Группы появятся по мере разбора")).toBeInTheDocument()
    client.setQueryData<Run>(keys.run("run1"), (run) => upsertGroup(run, AUTO))
    expect(await screen.findByRole("article", { name: "Pink Floyd - Animals" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeDisabled()
  })

  it("идущий разбор подхватывается из бэкенда", async () => {
    render({
      "GET /api/organize/runs": () => [makeRun({ id: "run7", state: "ready" })],
      "GET /api/organize/runs/run7": () => makeRun({ id: "run7", state: "ready", groups: [AUTO] }),
    })
    expect(await screen.findByRole("article", { name: "Pink Floyd - Animals" })).toBeInTheDocument()
    expect(screen.getByText("План готов")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeEnabled()
  })

  it("недоступный archive.org показан спокойно, остальные предупреждения как раньше", async () => {
    const problems = [
      { code: "caa_unavailable", message: "archive.org не отвечает: обложки взяты из Deezer и iTunes.", fatal: false },
      { code: "warning", message: "Не отвечали и были пропущены: api.deezer.com", fatal: false },
    ]
    render({
      "GET /api/organize/runs": () => [makeRun({ id: "run7", state: "ready" })],
      "GET /api/organize/runs/run7": () => makeRun({ id: "run7", state: "ready", groups: [AUTO], problems }),
    })
    const calm = (await screen.findByText(/archive\.org не отвечает/)).closest("li")
    const loud = screen.getByText(/api\.deezer\.com/).closest("li")
    expect(calm?.querySelector(".lucide-info")).not.toBeNull()
    expect(calm?.querySelector(".lucide-triangle-alert")).toBeNull()
    expect(loud?.querySelector(".lucide-triangle-alert")).not.toBeNull()
  })

  it("прерванный разбор можно применить; «Новый разбор» убирает его и открывает настройку", async () => {
    const { api } = render({
      "GET /api/organize/runs": () => [makeRun({ id: "run7", state: "canceled" })],
      "GET /api/organize/runs/run7": () => makeRun({ id: "run7", state: "canceled", groups: [AUTO] }),
      "DELETE /api/organize/runs/run7": () => undefined,
    })
    expect(await screen.findByText("Разбор прерван")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Применить выбранное/ })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Новый разбор" }))
    expect(await screen.findByRole("button", { name: "Начать разбор" })).toBeInTheDocument()
    await vi.waitFor(() =>
      expect(api.calls.some((call) => call.method === "DELETE" && call.path === "/api/organize/runs/run7")).toBe(true),
    )
  })

  it("разбор, которого больше нет, предлагает начать заново", async () => {
    useCurrentRun.setState({ runId: "gone", setup: false })
    render({
      "GET /api/organize/runs": () => [],
      "GET /api/organize/runs/gone": () => new Response(JSON.stringify({ detail: "разбор не найден" }), { status: 404 }),
    })
    expect(await screen.findByText("разбор не найден")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Новый разбор" }))
    expect(await screen.findByRole("button", { name: "Начать разбор" })).toBeInTheDocument()
  })
})
