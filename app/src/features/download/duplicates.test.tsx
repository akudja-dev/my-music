import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Duplicate } from "@/api/collection"
import type { ProbeResult } from "@/api/downloads"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeEntry, makeJob, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { duplicateHint, duplicateLabel, withoutIds } from "./duplicates"
import { PlaylistPreview } from "./PlaylistPreview"
import { useDownload } from "./store"
import { TrackPreview } from "./TrackPreview"

const initial = useDownload.getState()
const tags = makeEntry().tags
const READY = { root: "\\\\nas\\Music", state: "ready", tracks: 3, scanned_at: null, progress: null, total: null, message: null }

function duplicate(entryId: string, sameAlbum = true): Duplicate {
  return { entry_id: entryId, same_album: sameAlbum, path: `Band\\LP (1999)\\${entryId}.mp3`, title: null, artist: null, album: null }
}

const playlist = makeProbe({
  probe_id: "pl",
  kind: "playlist",
  is_album: true,
  title: "LP",
  album: { ...tags, title: null, artist: "Band", album: "LP", albumartist: "Band", year: 1999 },
  entries: [
    makeEntry({ id: "a", title: "A", tags: { ...tags, title: "Alpha" } }),
    makeEntry({ id: "b", title: "B", tags: { ...tags, title: "Beta" } }),
    makeEntry({ id: "c", title: "C", tags: { ...tags, title: "Gamma" } }),
  ],
})

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "preview", url: "https://youtube.com/playlist?list=x" }] }, true)
})

function setup(probe: ProbeResult, duplicates: Duplicate[], collection: string | null = "\\\\nas\\Music") {
  const api = mockApi({
    "POST /api/jobs": () => makeJob(),
    "POST /api/organize/predict": () => makePrediction(),
    "POST /api/collection/check": () => ({ status: READY, duplicates }),
  })
  const client = createTestClient()
  const settings = makeSettings()
  client.setQueryData(keys.settings, { ...settings, library: { ...settings.library, collection } })
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(
    probe.kind === "single" ? <TrackPreview probe={probe} /> : <PlaylistPreview probe={probe} />,
    client,
  )
  return api
}

const jobBody = (api: ReturnType<typeof mockApi>) => api.calls.find((call) => call.path === "/api/jobs")?.body

describe("дубли медиатеки", () => {
  it("подписи и снятие с выбора", () => {
    expect(duplicateLabel(duplicate("a"))).toBe("Уже есть")
    expect(duplicateLabel(duplicate("a", false))).toBe("Похоже, есть")
    expect(duplicateHint(duplicate("a"))).toBe("В медиатеке: Band\\LP (1999)\\a.mp3")
    expect([...withoutIds(new Set(["a", "b"]), ["a"])]).toEqual(["b"])
  })

  it("в плейлисте дубли отмечены и сняты с выбора", async () => {
    const api = setup(playlist, [duplicate("a"), duplicate("b", false)])
    expect(await screen.findByText("Уже есть")).toBeInTheDocument()
    expect(screen.getByText("Похоже, есть")).toBeInTheDocument()
    expect(screen.getByText("В медиатеке: 2")).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Alpha" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Beta" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Gamma" })).toBeChecked()
    expect(api.calls.find((call) => call.path === "/api/collection/check")?.body).toMatchObject({
      probe_id: "pl",
      mode: "album",
    })
  })

  it("дубль можно вернуть и скачать повторно", async () => {
    const api = setup(playlist, [duplicate("a")])
    await screen.findByText("Уже есть")
    await userEvent.click(screen.getByRole("checkbox", { name: "Alpha" }))
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toBeChecked()
    await userEvent.click(screen.getByRole("button", { name: "Скачать 3 из 3" }))
    await vi.waitFor(() => expect(jobBody(api)).toMatchObject({ entry_ids: ["a", "b", "c"], keep_duplicates: ["a"] }))
  })

  it("без медиатеки сверки нет", () => {
    const api = setup(playlist, [duplicate("a")], null)
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toBeChecked()
    expect(api.calls.some((call) => call.path === "/api/collection/check")).toBe(false)
  })

  it("одиночный трек: предупреждение и «Скачать повторно»", async () => {
    const api = setup(makeProbe(), [duplicate("e1", false)])
    expect(await screen.findByText("Похоже, этот трек уже есть в медиатеке")).toBeInTheDocument()
    expect(screen.getByText("Band\\LP (1999)\\e1.mp3")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать повторно" }))
    await vi.waitFor(() => expect(jobBody(api)).toMatchObject({ entry_ids: ["e1"], keep_duplicates: ["e1"] }))
  })
})
