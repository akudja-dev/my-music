import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeSocket } from "@/test/fake-socket"
import { EventSocket } from "./events"

const endpoint = { url: "http://127.0.0.1:9000", token: "a b" }

function make() {
  return new EventSocket((url) => new FakeSocket(url), [100, 200])
}

beforeEach(() => {
  FakeSocket.all = []
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe("EventSocket", () => {
  it("строит адрес WebSocket с токеном", () => {
    make().connect(endpoint)
    expect(FakeSocket.all[0].url).toBe("ws://127.0.0.1:9000/ws?t=a%20b")
  })

  it("доставляет события по типу и отписывает", () => {
    const socket = make()
    const counts: number[] = []
    const stop = socket.on("decisions", (data) => counts.push(data.count))
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    FakeSocket.all[0].send({ type: "decisions", data: { count: 4 }, ts: 1 })
    FakeSocket.all[0].send({ type: "inbox", data: {}, ts: 2 })
    stop()
    FakeSocket.all[0].send({ type: "decisions", data: { count: 5 }, ts: 3 })
    expect(counts).toEqual([4])
  })

  it("переподключается с паузой и сообщает статус", () => {
    const socket = make()
    const statuses: string[] = []
    socket.onStatus((status) => statuses.push(status))
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    FakeSocket.all[0].drop()
    expect(FakeSocket.all).toHaveLength(1)
    vi.advanceTimersByTime(100)
    expect(FakeSocket.all).toHaveLength(2)
    FakeSocket.all[1].drop()
    vi.advanceTimersByTime(199)
    expect(FakeSocket.all).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(FakeSocket.all).toHaveLength(3)
    expect(statuses).toEqual(["connecting", "open", "closed", "connecting", "closed", "connecting"])
  })

  it("после disconnect не переподключается", () => {
    const socket = make()
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    socket.disconnect()
    vi.advanceTimersByTime(10_000)
    expect(FakeSocket.all).toHaveLength(1)
    expect(FakeSocket.all[0].closed).toBe(true)
    expect(socket.state).toBe("idle")
  })

  it("ошибка обработчика и мусор в сообщении не ломают доставку", () => {
    const socket = make()
    const seen: number[] = []
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    socket.on("decisions", () => {
      throw new Error("сломан")
    })
    socket.on("decisions", (data) => seen.push(data.count))
    socket.connect(endpoint)
    FakeSocket.all[0].onmessage?.({ data: "{не json" })
    FakeSocket.all[0].send({ type: "decisions", data: { count: 1 }, ts: 1 })
    expect(seen).toEqual([1])
  })

  it("мертвое соединение без close перезапускается сторожем", () => {
    const socket = make()
    const statuses: string[] = []
    socket.onStatus((status) => statuses.push(status))
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    // Связь умерла, но onclose не пришёл: статус остался бы "open" навсегда.
    FakeSocket.all[0].readyState = 3
    vi.advanceTimersByTime(30_000)
    expect(FakeSocket.all[0].closed).toBe(true)
    expect(socket.state).toBe("closed")
    vi.advanceTimersByTime(100)
    expect(FakeSocket.all).toHaveLength(2)
    expect(statuses).toEqual(["connecting", "open", "closed", "connecting"])
  })

  it("живое соединение сторож не трогает", () => {
    const socket = make()
    socket.connect(endpoint)
    FakeSocket.all[0].open()
    vi.advanceTimersByTime(120_000)
    expect(FakeSocket.all).toHaveLength(1)
    expect(FakeSocket.all[0].closed).toBe(false)
    expect(socket.state).toBe("open")
  })
})
