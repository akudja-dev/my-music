import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeEntry, makeJob, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { PlaylistPreview } from "./PlaylistPreview"
import { useDownload } from "./store"

const initial = useDownload.getState()
const tags = makeEntry().tags

const probe = makeProbe({
  probe_id: "pl",
  kind: "playlist",
  is_album: true,
  title: "LP",
  album: { ...tags, title: null, artist: "Band", album: "LP", albumartist: "Band", year: 1999 },
  entries: [
    makeEntry({ id: "a", title: "A", tags: { ...tags, title: "Alpha" } }),
    makeEntry({ id: "b", title: "B", already_downloaded: true, tags: { ...tags, title: "Beta" } }),
    makeEntry({ id: "c", title: "C", available: false, tags: { ...tags, title: "Gamma" } }),
  ],
})

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "preview", url: "https://youtube.com/playlist?list=x" }] }, true)
})

function setup() {
  const api = mockApi({ "POST /api/jobs": () => makeJob(), "POST /api/organize/predict": () => makePrediction() })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<PlaylistPreview probe={probe} />, client)
  return api
}

function jobBody(api: ReturnType<typeof mockApi>) {
  return api.calls.find((call) => call.path === "/api/jobs")?.body
}

describe("PlaylistPreview", () => {
  it("по умолчанию не отмечены скачанные и недоступные", () => {
    setup()
    expect(screen.getByRole("button", { name: "Скачать 1 из 2" })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Alpha" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Beta" })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Gamma" })).toBeDisabled()
    expect(screen.getByText("Уже скачано")).toBeInTheDocument()
  })

  it("«Выбрать всё» и режим отдельных треков", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать всё" }))
    expect(screen.getByRole("button", { name: "Скачать 2 из 2" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("radio", { name: "Отдельные треки" }))
    expect(screen.queryByLabelText("Название альбома")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать 2 из 2" }))
    await vi.waitFor(() => expect(jobBody(api)).toMatchObject({ entry_ids: ["a", "b"], mode: "tracks" }))
    expect(jobBody(api)).toMatchObject({ album_override: null })
  })

  it("правка альбома уходит в album_override", async () => {
    const api = setup()
    const album = screen.getByLabelText("Название альбома")
    await userEvent.clear(album)
    await userEvent.type(album, "LP (Deluxe)")
    await userEvent.click(screen.getByRole("button", { name: "Скачать 1 из 2" }))
    await vi.waitFor(() =>
      expect(jobBody(api)).toMatchObject({
        probe_id: "pl",
        entry_ids: ["a"],
        mode: "album",
        album_override: { album: "LP (Deluxe)" },
      }),
    )
  })

  it("фильтр и «Снять всё» не трогают скрытые треки", async () => {
    setup()
    await userEvent.click(screen.getByRole("button", { name: "Выбрать всё" }))
    await userEvent.type(screen.getByLabelText("Фильтр треков"), "Alpha")
    await userEvent.click(screen.getByRole("button", { name: "Снять всё" }))
    await userEvent.clear(screen.getByLabelText("Фильтр треков"))
    expect(screen.getByRole("button", { name: "Скачать 1 из 2" })).toBeInTheDocument()
    expect(screen.getByRole("checkbox", { name: "Beta" })).toBeChecked()
  })

  it("проверка в MusicBrainz по кнопке", async () => {
    const api = setup()
    expect(api.calls.some((call) => call.path === "/api/organize/predict")).toBe(false)
    await userEvent.click(screen.getByRole("button", { name: "Проверить в MusicBrainz" }))
    expect(await screen.findByText("Надёжное совпадение", {}, { timeout: 3000 })).toBeInTheDocument()
    expect(api.calls.find((call) => call.path === "/api/organize/predict")?.body).toMatchObject({
      probe_id: "pl",
      entry_ids: ["a"],
      mode: "album",
    })
  })
})
