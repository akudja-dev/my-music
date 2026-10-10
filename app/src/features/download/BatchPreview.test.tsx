import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makeJob, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { BatchPreview } from "./BatchPreview"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()
const urls = ["https://youtu.be/good", "https://youtu.be/bad"]

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "batch", urls, dropped: 0 }] }, true)
})

describe("BatchPreview", () => {
  it("битая ссылка показывает ошибку и не мешает остальным", async () => {
    const api = mockApi({
      "POST /api/probe": ({ body }) => {
        const { url } = body as { url: string }
        if (url.endsWith("bad")) {
          return new Response(
            JSON.stringify({ detail: { code: "unavailable", message: "Видео недоступно", action: null } }),
            { status: 422, headers: { "Content-Type": "application/json" } },
          )
        }
        return makeProbe({ probe_id: "good", title: "Хорошая песня" })
      },
      "POST /api/jobs": () => makeJob(),
    })
    const client = createTestClient()
    client.setQueryData(keys.settings, makeSettings())
    client.setQueryData(keys.presets, PRESETS)
    renderWithProviders(<BatchPreview urls={urls} dropped={0} />, client)
    expect(await screen.findByText("Видео недоступно")).toBeInTheDocument()
    expect(await screen.findByText("Хорошая песня")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Скачать всё (1)" }))
    await vi.waitFor(() => expect(api.calls.filter((call) => call.path === "/api/jobs")).toHaveLength(1))
    expect(api.calls.find((call) => call.path === "/api/jobs")?.body).toMatchObject({
      probe_id: "good",
      entry_ids: ["e1"],
      mode: "tracks",
    })
    await vi.waitFor(() => expect(currentView(useDownload.getState()).kind).toBe("home"))
  })
})
