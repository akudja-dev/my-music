import { create } from "zustand"
import type { SearchSource } from "@/api/downloads"
import { parseInput } from "@/lib/url"

export type DownloadView =
  | { kind: "home" }
  | { kind: "search"; query: string }
  | { kind: "preview"; url: string }
  | { kind: "batch"; urls: string[]; dropped: number }

/** Больше ссылок за раз не открывается: каждая это отдельный запрос к yt-dlp. */
export const MAX_BATCH = 10

const HOME: DownloadView = { kind: "home" }

function viewFor(urls: string[]): DownloadView {
  if (urls.length === 1) return { kind: "preview", url: urls[0] }
  return { kind: "batch", urls: urls.slice(0, MAX_BATCH), dropped: Math.max(0, urls.length - MAX_BATCH) }
}

interface DownloadState {
  input: string
  /** Экраны поверх главного: последний показан, «Назад» снимает его. */
  stack: DownloadView[]
  source: SearchSource
  clipboardUrl: string | null
  dismissedClipboard: string | null
  setInput: (input: string) => void
  setSource: (source: SearchSource) => void
  submit: (text?: string) => void
  openUrls: (urls: string[]) => void
  openResult: (url: string) => void
  back: () => void
  reset: () => void
  offerClipboard: (url: string | null) => void
  dismissClipboard: () => void
}

export function currentView(state: Pick<DownloadState, "stack">): DownloadView {
  return state.stack.at(-1) ?? HOME
}

export const useDownload = create<DownloadState>()((set, get) => ({
  input: "",
  stack: [],
  source: "ytmusic_songs",
  clipboardUrl: null,
  dismissedClipboard: null,
  setInput: (input) => set({ input }),
  setSource: (source) => set({ source }),
  submit: (text) => {
    const parsed = parseInput(text ?? get().input)
    if (parsed.kind === "empty") return
    set({ stack: [parsed.kind === "search" ? { kind: "search", query: parsed.query } : viewFor(parsed.urls)] })
  },
  openUrls: (urls) => {
    if (urls.length) set({ stack: [viewFor(urls)], input: urls.join("\n") })
  },
  openResult: (url) => set((state) => ({ stack: [...state.stack, { kind: "preview", url }] })),
  back: () => set((state) => ({ stack: state.stack.slice(0, -1) })),
  reset: () => set({ stack: [], input: "" }),
  offerClipboard: (url) => set((state) => ({ clipboardUrl: url && url !== state.dismissedClipboard ? url : null })),
  dismissClipboard: () =>
    set((state) => ({ dismissedClipboard: state.clipboardUrl ?? state.dismissedClipboard, clipboardUrl: null })),
}))
