import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProbeResult } from "@/api/downloads"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeJob, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { currentView, useDownload } from "./store"
import { TrackPreview } from "./TrackPreview"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "preview", url: "https://youtu.be/e1" }] }, true)
})

function setup(probe: ProbeResult = makeProbe()) {
  const api = mockApi({ "POST /api/organize/predict": () => makePrediction(), "POST /api/jobs": () => makeJob() })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<TrackPreview probe={probe} />, client)
  return api
}

describe("TrackPreview", () => {
  it("показывает трек, формат и прогноз", async () => {
    setup()
    expect(screen.getByRole("heading", { name: "Song" })).toBeInTheDocument()
    expect(screen.getByText("Opus 160 kbps, без перекодирования")).toBeInTheDocument()
    expect(await screen.findByText("Надёжное совпадение")).toBeInTheDocument()
    expect(screen.getByText("Band\\Album (2001)\\01 - Song.opus")).toBeInTheDocument()
    expect(document.querySelector('img[src*="/api/covers/release/r1"]')).not.toBeNull()
  })

  it("правка названия уходит в задание, после постановки экран сбрасывается", async () => {
    const api = setup()
    const title = screen.getByLabelText("Название")
    await userEvent.clear(title)
    await userEvent.type(title, "Song (Live)")
    await userEvent.click(screen.getByRole("button", { name: "Скачать" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/jobs")).toBe(true))
    expect(api.calls.find((call) => call.path === "/api/jobs")?.body).toEqual({
      probe_id: "p1",
      entry_ids: ["e1"],
      mode: "tracks",
      options: { format: "original", mp3_quality: "320", sponsorblock: true, split_chapters: false },
      overrides: { e1: { title: "Song (Live)" } },
    })
    await vi.waitFor(() => expect(currentView(useDownload.getState()).kind).toBe("home"))
  })

  it("выбор MP3 меняет сводку", async () => {
    setup()
    await userEvent.click(screen.getByRole("radio", { name: "MP3" }))
    expect(
      screen.getByText("MP3 320 kbps, перекодирование из Opus 160 kbps, качество не вырастет"),
    ).toBeInTheDocument()
  })

  it("главы предлагают разбивку и попадают в опции задания", async () => {
    const chapters = [
      { title: "Intro", start: 0, end: 60 },
      { title: "Main", start: 60, end: 180 },
      { title: "Outro", start: 180, end: 215 },
    ]
    const api = setup(makeProbe({ chapters }))
    await userEvent.click(screen.getByLabelText("Разбить на треки по главам"))
    expect(screen.getByText("разбивка на 3 трека по главам")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать" }))
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.path === "/api/jobs")?.body).toMatchObject({
        options: { split_chapters: true },
      }),
    )
  })
})
