import type { SocketLike } from "@/api/events"

/** Подмена WebSocket: тест сам открывает соединение, присылает сообщения и рвёт связь. */
export class FakeSocket implements SocketLike {
  static all: FakeSocket[] = []

  onopen: (() => void) | null = null
  onmessage: ((event: { data: unknown }) => void) | null = null
  onclose: (() => void) | null = null
  onerror: (() => void) | null = null
  closed = false
  /** Как у настоящего WebSocket: 1 открыт, 3 закрыт. Сторож сверяет это поле. */
  readyState = 1
  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeSocket.all.push(this)
  }

  close(): void {
    this.closed = true
    this.onclose?.()
  }

  open(): void {
    this.onopen?.()
  }

  send(message: unknown): void {
    this.onmessage?.({ data: JSON.stringify(message) })
  }

  drop(): void {
    this.onclose?.()
  }
}
