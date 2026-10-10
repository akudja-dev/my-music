import { create } from "zustand"
import type { BackendState, Endpoint } from "@/api/backend"
import type { SocketStatus } from "@/api/events"

interface ConnectionState {
  backend: BackendState
  endpoint: Endpoint | null
  socket: SocketStatus
  /** WebSocket хоть раз открылся: после этого обрыв показывается баннером. */
  everConnected: boolean
  setBackend: (backend: BackendState) => void
  setEndpoint: (endpoint: Endpoint | null) => void
  setSocket: (socket: SocketStatus) => void
}

export const useConnection = create<ConnectionState>()((set) => ({
  backend: { state: "starting" },
  endpoint: null,
  socket: "idle",
  everConnected: false,
  setBackend: (backend) => set({ backend }),
  setEndpoint: (endpoint) => set({ endpoint }),
  setSocket: (socket) => set((state) => ({ socket, everConnected: state.everConnected || socket === "open" })),
}))
