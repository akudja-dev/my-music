import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { BackendState, Endpoint } from "@/api/backend"
import { configureApi, currentEndpoint } from "@/api/client"
import { EventSocket } from "@/api/events"
import { useConnection } from "@/stores/connection"
import { FakeSocket } from "@/test/fake-socket"
import { type ConnectionDeps, useBackendConnection } from "./useBackendConnection"

const initial = useConnection.getState()

interface Options {
  endpoints: Endpoint[]
  first?: () => Promise<BackendState>
}

function setup({ endpoints, first = async () => ({ state: "starting" }) }: Options) {
  let handler: (state: BackendState) => void = () => undefined
  const queue = [...endpoints]
  const deps: ConnectionDeps = {
    fetchBackendState: first,
    fetchEndpoint: async () => queue.shift() ?? null,
    onBackendState: async (next) => {
      handler = next
      return () => undefined
    },
    socket: new EventSocket((url) => new FakeSocket(url), [100]),
    invalidate: vi.fn(),
  }
  const hook = renderHook(() => useBackendConnection(deps))
  return { deps, hook, emit: (state: BackendState) => handler(state) }
}

beforeEach(() => {
  FakeSocket.all = []
  useConnection.setState(initial, true)
})

afterEach(() => {
  configureApi(null)
})

describe("useBackendConnection", () => {
  it("готовность даёт адрес запросам и WebSocket", async () => {
    const { deps, emit } = setup({ endpoints: [{ url: "http://127.0.0.1:5001", token: "t" }] })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(currentEndpoint()?.url).toBe("http://127.0.0.1:5001"))
    expect(useConnection.getState().endpoint?.url).toBe("http://127.0.0.1:5001")
    expect(FakeSocket.all.at(-1)?.url).toBe("ws://127.0.0.1:5001/ws?t=t")
    expect(deps.invalidate).toHaveBeenCalledTimes(1)
  })

  it("перезапуск на новом порту переподключает без перезагрузки окна", async () => {
    const { emit } = setup({
      endpoints: [
        { url: "http://127.0.0.1:5001", token: "t" },
        { url: "http://127.0.0.1:5002", token: "t" },
      ],
    })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(currentEndpoint()?.url).toBe("http://127.0.0.1:5001"))
    emit({ state: "restarting", attempt: 1, message: "упал" })
    await vi.waitFor(() => expect(currentEndpoint()).toBeNull())
    expect(FakeSocket.all[0].closed).toBe(true)
    expect(useConnection.getState().backend.state).toBe("restarting")
    emit({ state: "ready", port: 5002, pid: 2 })
    await vi.waitFor(() => expect(currentEndpoint()?.url).toBe("http://127.0.0.1:5002"))
    expect(FakeSocket.all.at(-1)?.url).toBe("ws://127.0.0.1:5002/ws?t=t")
  })

  it("поздний ответ о статусе не перекрывает пришедшее событие", async () => {
    let answer: (state: BackendState) => void = () => undefined
    const { emit } = setup({
      endpoints: [{ url: "http://127.0.0.1:5001", token: "t" }],
      first: () => new Promise((resolve) => (answer = resolve)),
    })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(currentEndpoint()).not.toBeNull())
    answer({ state: "starting" })
    await Promise.resolve()
    expect(useConnection.getState().backend.state).toBe("ready")
  })

  it("снятие с экрана закрывает WebSocket", async () => {
    const { emit, hook } = setup({ endpoints: [{ url: "http://127.0.0.1:5001", token: "t" }] })
    emit({ state: "ready", port: 5001, pid: 1 })
    await vi.waitFor(() => expect(FakeSocket.all).toHaveLength(1))
    hook.unmount()
    expect(FakeSocket.all[0].closed).toBe(true)
  })
})
