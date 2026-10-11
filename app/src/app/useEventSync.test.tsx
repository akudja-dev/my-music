import { QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { EventSocket } from "@/api/events"
import { keys } from "@/api/queries"
import type { Run } from "@/api/runs"
import type { Job } from "@/api/types"
import { notifyInBackground } from "@/lib/platform"
import { useOrganizer } from "@/stores/organizer"
import { useRunClock } from "@/stores/runClock"
import { useToolsActivity } from "@/stores/toolsActivity"
import { makeGroup, makeItem, makeJob, makeRun } from "@/test/fixtures"
import { FakeSocket } from "@/test/fake-socket"
import { createTestClient } from "@/test/render"
import { useEventSync } from "./useEventSync"

vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn(), success: vi.fn() } }))
vi.mock("@/lib/platform", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/platform")>()),
  notifyInBackground: vi.fn(async () => undefined),
}))

const idleOrganizer = useOrganizer.getState()

function setup() {
  const client = createTestClient()
  const socket = new EventSocket((url) => new FakeSocket(url), [100])
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  renderHook(() => useEventSync(socket), { wrapper })
  socket.connect({ url: "http://127.0.0.1:1", token: "t" })
  const server = FakeSocket.all[FakeSocket.all.length - 1]
  server.open()
  return { client, server }
}

beforeEach(() => {
  FakeSocket.all = []
  useOrganizer.setState(idleOrganizer, true)
  useRunClock.setState({ clocks: {} })
  useToolsActivity.setState({ installs: {}, ytdlp: null })
})

describe("useEventSync", () => {
  it("прогресс и смена состояния задания попадают в кэш", () => {
    const { client, server } = setup()
    client.setQueryData(keys.activeJobs, [makeJob({ state: "running", items: [makeItem({ state: "downloading" })] })])
    server.send({
      type: "job_progress",
      data: {
        id: "i1",
        job_id: "j1",
        state: "downloading",
        progress: 0.5,
        downloaded_bytes: 5,
        total_bytes: 10,
        speed: 1,
        eta: 5,
      },
      ts: 1,
    })
    expect(client.getQueryData<Job[]>(keys.activeJobs)?.[0].progress).toBe(0.5)
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 2 })
    expect(client.getQueryData<Job[]>(keys.activeJobs)).toEqual([])
  })

  it("событие без загруженного списка не создаёт кэш", () => {
    const { client, server } = setup()
    server.send({ type: "job", data: makeJob({ id: "new", state: "queued" }), ts: 1 })
    expect(client.getQueryData(keys.activeJobs)).toBeUndefined()
  })

  it("завершённое задание перечитывает историю", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done" }), ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
  })

  it("убранное из очереди задание не возвращается в список, история обновляется", () => {
    const { client, server } = setup()
    client.setQueryData(keys.jobs, [makeJob({ state: "done" }), makeJob({ id: "other", state: "done" })])
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done", hidden: true }), ts: 1 })
    expect(client.getQueryData<Job[]>(keys.jobs)?.map((job) => job.id)).toEqual(["other"])
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
    expect(notifyInBackground).not.toHaveBeenCalled()
  })

  it("решения перечитываются по событию", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "decisions", data: { count: 2 }, ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.decisions })
  })

  it("входящие и журнал перечитываются, организатор сообщает, чем занят", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "inbox", data: {}, ts: 1 })
    server.send({ type: "journals", data: {}, ts: 2 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.inbox })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.history })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.journals })
    server.send({ type: "organizer", data: { busy: true, task: "Опознаю входящие", queued: 2 }, ts: 3 })
    server.send({
      type: "organizer_progress",
      data: { task: "Входящие", stage: "identify", current: 1, total: 3, message: "Band - Song" },
      ts: 4,
    })
    expect(useOrganizer.getState()).toMatchObject({
      busy: true,
      task: "Опознаю входящие",
      queued: 2,
      progress: { current: 1, total: 3, message: "Band - Song" },
    })
    server.send({ type: "organizer", data: { busy: false, task: null, queued: 0 }, ts: 5 })
    expect(useOrganizer.getState()).toMatchObject({ busy: false, task: null, progress: null })
  })

  it("события разбора дописывают кэш: группы, ход, состояние", () => {
    const { client, server } = setup()
    client.setQueryData(keys.run("run1"), makeRun({ groups: [makeGroup({ group_id: "a" })] }))
    server.send({ type: "run_group", data: { run_id: "run1", group: makeGroup({ group_id: "b" }) }, ts: 1 })
    server.send({
      type: "run_progress",
      data: { run_id: "run1", stage: "identify", current: 2, total: 5, message: "Band - Album" },
      ts: 2,
    })
    server.send({ type: "run", data: makeRun({ state: "ready", stage: "identify", current: 5, total: 5 }), ts: 3 })
    const run = client.getQueryData<Run>(keys.run("run1"))
    expect(run?.groups.map((group) => group.group_id)).toEqual(["a", "b"])
    expect(run).toMatchObject({ state: "ready", current: 5, total: 5 })
    expect(useRunClock.getState().clocks.run1).toMatchObject({ stage: "identify" })
  })

  it("итог задания даёт уведомление Windows один раз", () => {
    const { client, server } = setup()
    client.setQueryData(keys.jobs, [makeJob({ state: "running" })])
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "pending" }), ts: 1 })
    expect(notifyInBackground).not.toHaveBeenCalled()
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 2 })
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 3 })
    expect(notifyInBackground).toHaveBeenCalledTimes(1)
    expect(notifyInBackground).toHaveBeenCalledWith("Загрузка готова", "«Song» в библиотеке")
  })

  it("о задании, которое уже было готово до открытия, уведомления нет", () => {
    const { server } = setup()
    server.send({ type: "job", data: makeJob({ state: "done", organize_state: "done" }), ts: 1 })
    expect(notifyInBackground).not.toHaveBeenCalled()
  })

  it("ключи и ход установки приходят событиями", () => {
    const { client, server } = setup()
    server.send({ type: "secrets", data: { lastfm_api_key: true, acoustid_api_key: false }, ts: 1 })
    expect(client.getQueryData(keys.secrets)).toEqual({ lastfm_api_key: true, acoustid_api_key: false })
    server.send({
      type: "tool_install",
      data: { name: "ffmpeg", state: "downloading", done: 1, total: 4, status: null, message: null },
      ts: 2,
    })
    expect(useToolsActivity.getState().installs.ffmpeg?.done).toBe(1)
  })
})
