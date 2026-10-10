import { QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { EventSocket } from "@/api/events"
import { keys } from "@/api/queries"
import type { Job } from "@/api/types"
import { makeItem, makeJob } from "@/test/fixtures"
import { FakeSocket } from "@/test/fake-socket"
import { createTestClient } from "@/test/render"
import { useEventSync } from "./useEventSync"

vi.mock("sonner", () => ({ toast: { info: vi.fn(), warning: vi.fn(), error: vi.fn() } }))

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

  it("решения перечитываются по событию", () => {
    const { client, server } = setup()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    server.send({ type: "decisions", data: { count: 2 }, ts: 1 })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.decisions })
  })
})
