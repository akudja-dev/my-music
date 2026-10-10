import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeSearchItem } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { SearchResults } from "./SearchResults"
import { currentView, useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState({ ...initial, stack: [{ kind: "search", query: "song" }] }, true)
})

function searchRoute(title = "Найденная песня") {
  return ({ body }: { body: unknown }) => {
    const request = body as { query: string; source: string }
    return { query: request.query, source: request.source, items: [makeSearchItem({ title })] }
  }
}

describe("SearchResults", () => {
  it("показывает результаты и открывает превью по клику", async () => {
    const api = mockApi({ "POST /api/search": searchRoute() })
    renderWithProviders(<SearchResults query="song" />)
    await userEvent.click(await screen.findByRole("button", { name: /Найденная песня/ }))
    expect(currentView(useDownload.getState())).toEqual({
      kind: "preview",
      url: "https://music.youtube.com/watch?v=s1",
    })
    expect(api.calls[0].body).toEqual({ query: "song", source: "ytmusic_songs" })
  })

  it("смена источника ищет заново", async () => {
    const api = mockApi({ "POST /api/search": searchRoute() })
    renderWithProviders(<SearchResults query="song" />)
    await screen.findByRole("button", { name: /Найденная песня/ })
    await userEvent.click(screen.getByRole("radio", { name: "SoundCloud" }))
    await vi.waitFor(() => expect(api.calls.at(-1)?.body).toEqual({ query: "song", source: "soundcloud" }))
  })

  it("ошибка показывает действие", async () => {
    mockApi({
      "POST /api/search": () =>
        new Response(JSON.stringify({ detail: { code: "network", message: "Нет сети", action: "retry" } }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }),
    })
    renderWithProviders(<SearchResults query="song" />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Нет сети")
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument()
  })
})
