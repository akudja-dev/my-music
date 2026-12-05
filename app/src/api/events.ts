import type { Endpoint } from "./backend"
import type { EventPayloads, EventType } from "./types"

export interface ServerMessage<K extends EventType = EventType> {
  type: K
  data: EventPayloads[K]
  ts: number
}

export type SocketStatus = "idle" | "connecting" | "open" | "closed"

/** То, что нужно от WebSocket: удобно подменять в тестах. */
export interface SocketLike {
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: (() => void) | null
  onerror: (() => void) | null
  /** Есть у настоящего WebSocket; у тестовой подмены может отсутствовать. */
  readyState?: number
  close(): void
}

type Listener = (data: unknown, message: ServerMessage) => void
type StatusListener = (status: SocketStatus, previous: SocketStatus) => void

const DEFAULT_DELAYS = [500, 1000, 2000, 4000, 8000] as const
const browserSocket = (url: string): SocketLike => new WebSocket(url) as unknown as SocketLike
const SOCKET_OPEN = 1
/** Как часто проверяем, что соединение ещё живо: close мог не прийти. */
const WATCHDOG_INTERVAL = 30_000

/**
 * WebSocket событий бэкенда. Обрыв переподключается с нарастающей паузой,
 * подписки живут дольше соединения, их не нужно восстанавливать.
 */
export class EventSocket {
  private socket: SocketLike | null = null
  private endpoint: Endpoint | null = null
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private watchdog: ReturnType<typeof setInterval> | null = null
  private status: SocketStatus = "idle"
  private readonly listeners = new Map<string, Set<Listener>>()
  private readonly statusListeners = new Set<StatusListener>()
  private readonly factory: (url: string) => SocketLike
  private readonly delays: readonly number[]

  constructor(factory: (url: string) => SocketLike = browserSocket, delays: readonly number[] = DEFAULT_DELAYS) {
    this.factory = factory
    this.delays = delays
  }

  get state(): SocketStatus {
    return this.status
  }

  connect(endpoint: Endpoint): void {
    this.endpoint = endpoint
    this.attempt = 0
    this.clearTimer()
    this.dropSocket()
    this.open()
  }

  disconnect(): void {
    this.endpoint = null
    this.clearTimer()
    this.dropSocket()
    this.setStatus("idle")
  }

  on<K extends EventType>(type: K, listener: (data: EventPayloads[K], message: ServerMessage<K>) => void): () => void {
    let set = this.listeners.get(type)
    if (!set) {
      set = new Set()
      this.listeners.set(type, set)
    }
    const entry = listener as unknown as Listener
    set.add(entry)
    return () => {
      set.delete(entry)
    }
  }

  onStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  private open(): void {
    const endpoint = this.endpoint
    if (!endpoint) return
    const url = `${endpoint.url.replace(/^http/, "ws")}/ws?t=${encodeURIComponent(endpoint.token)}`
    const socket = this.factory(url)
    this.socket = socket
    this.setStatus("connecting")
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.attempt = 0
      this.setStatus("open")
      this.startWatchdog()
    }
    socket.onmessage = (event) => {
      if (this.socket === socket) this.dispatch(event.data)
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.socket = null
      this.stopWatchdog()
      this.setStatus("closed")
      this.scheduleReconnect()
    }
    // За ошибкой всегда следует close, переподключение там.
    socket.onerror = () => undefined
  }

  /** Соединение могло умереть без close: сверяем готовность и рвём сами. */
  private startWatchdog(): void {
    this.stopWatchdog()
    this.watchdog = setInterval(() => {
      const socket = this.socket
      if (!socket || socket.readyState === undefined || socket.readyState === SOCKET_OPEN) return
      this.dropSocket()
      this.setStatus("closed")
      this.scheduleReconnect()
    }, WATCHDOG_INTERVAL)
  }

  private stopWatchdog(): void {
    if (this.watchdog !== null) clearInterval(this.watchdog)
    this.watchdog = null
  }

  private dispatch(raw: unknown): void {
    if (typeof raw !== "string") return
    let message: ServerMessage
    try {
      message = JSON.parse(raw) as ServerMessage
    } catch {
      return
    }
    if (!message || typeof message.type !== "string") return
    for (const listener of this.listeners.get(message.type) ?? []) {
      try {
        listener(message.data, message)
      } catch (error) {
        console.error("обработчик события", message.type, error)
      }
    }
  }

  private scheduleReconnect(): void {
    if (!this.endpoint) return
    const delay = this.delays[Math.min(this.attempt, this.delays.length - 1)]
    this.attempt += 1
    this.timer = setTimeout(() => {
      this.timer = null
      this.open()
    }, delay)
  }

  private dropSocket(): void {
    this.stopWatchdog()
    const socket = this.socket
    this.socket = null
    if (!socket) return
    socket.onopen = null
    socket.onmessage = null
    socket.onclose = null
    socket.onerror = null
    socket.close()
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private setStatus(next: SocketStatus): void {
    if (next === this.status) return
    const previous = this.status
    this.status = next
    for (const listener of this.statusListeners) listener(next, previous)
  }
}

/** Общее соединение приложения. */
export const events = new EventSocket()
