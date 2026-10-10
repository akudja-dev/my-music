import { useEffect } from "react"
import { type BackendState, type Endpoint, fetchBackendState, fetchEndpoint, onBackendState } from "@/api/backend"
import { configureApi } from "@/api/client"
import { type EventSocket, events } from "@/api/events"
import { queryClient } from "@/api/queries"
import { logInfo } from "@/lib/logging"
import { useConnection } from "@/stores/connection"

export interface ConnectionDeps {
  fetchBackendState: () => Promise<BackendState>
  fetchEndpoint: () => Promise<Endpoint | null>
  onBackendState: (handler: (state: BackendState) => void) => Promise<() => void>
  socket: EventSocket
  invalidate: () => void
}

const defaultDeps: ConnectionDeps = {
  fetchBackendState: () => fetchBackendState(),
  fetchEndpoint: () => fetchEndpoint(),
  onBackendState,
  socket: events,
  invalidate: () => void queryClient.invalidateQueries(),
}

/**
 * Связь с бэкендом: статус от оболочки, адрес и токен для запросов, WebSocket
 * событий. Новый адрес (перезапуск на другом порту) подхватывается без
 * перезагрузки окна, кэш при этом перечитывается. Событие статуса новее ответа
 * на начальный запрос, поэтому поздний ответ отбрасывается.
 */
export function useBackendConnection(deps: ConnectionDeps = defaultDeps): void {
  useEffect(() => {
    const store = useConnection.getState
    let disposed = false
    let gotEvent = false
    let dropped = false
    let current: Endpoint | null = null

    const apply = async (state: BackendState) => {
      if (disposed) return
      store().setBackend(state)
      if (state.state !== "ready") {
        current = null
        deps.socket.disconnect()
        configureApi(null)
        store().setEndpoint(null)
        return
      }
      const endpoint = await deps.fetchEndpoint()
      if (disposed || !endpoint) return
      if (current && current.url === endpoint.url && current.token === endpoint.token) return
      current = endpoint
      configureApi(endpoint)
      store().setEndpoint(endpoint)
      deps.socket.connect(endpoint)
      deps.invalidate()
    }

    const stopSocket = deps.socket.onStatus((status) => {
      const first = status === "open" && !store().everConnected
      store().setSocket(status)
      if (status === "closed") dropped = true
      if (status === "open" && dropped) {
        // Пока связи не было, события терялись: списки перечитываются.
        dropped = false
        deps.invalidate()
      }
      if (first) logInfo("интерфейс подключился к сервису")
    })

    let stopListening: (() => void) | undefined
    void deps
      .onBackendState((state) => {
        gotEvent = true
        void apply(state)
      })
      .then((stop) => {
        if (disposed) stop()
        else stopListening = stop
      })

    deps.fetchBackendState().then(
      (state) => {
        if (!gotEvent) void apply(state)
      },
      (error: unknown) => {
        if (!gotEvent) void apply({ state: "failed", message: String(error) })
      },
    )

    return () => {
      disposed = true
      stopListening?.()
      stopSocket()
      deps.socket.disconnect()
    }
  }, [deps])
}
