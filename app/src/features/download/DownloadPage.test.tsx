import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { PRESETS, makePrediction, makeProbe, makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { DownloadPage } from "./DownloadPage"
import { useDownload } from "./store"

const initial = useDownload.getState()

beforeEach(() => {
  useDownload.setState(initial, true)
})

function setup(probeRoute: (request: { body: unknown }) => unknown) {
  const api = mockApi({
    "POST /api/probe": probeRoute,
    "POST /api/organize/predict": () => makePrediction(),
    "GET /api/history": () => [],
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, makeSettings())
  client.setQueryData(keys.presets, PRESETS)
  renderWithProviders(<DownloadPage />, client)
  return api
}

describe("DownloadPage", () => {
  it("ссылка из поля открывает превью, «Назад» возвращает домой", async () => {
    const api = setup(() => makeProbe())
    await userEvent.type(screen.getByLabelText("Ссылка или поисковый запрос"), "https://youtu.be/e1{Enter}")
    expect(await screen.findByRole("heading", { name: "Song" })).toBeInTheDocument()
    expect(api.calls.find((call) => call.path === "/api/probe")?.body).toEqual({ url: "https://youtu.be/e1" })
    await userEvent.click(screen.getByRole("button", { name: "Назад" }))
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })

  it("ошибка пробы показывает действие, а не вечный скелетон", async () => {
    setup(
      () =>
        new Response(
          JSON.stringify({
            detail: { code: "sign_in", message: "YouTube просит подтвердить вход", action: "enable_cookies" },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
    )
    await userEvent.type(screen.getByLabelText("Ссылка или поисковый запрос"), "https://youtu.be/private{Enter}")
    expect(await screen.findByRole("alert")).toHaveTextContent("YouTube просит подтвердить вход")
    expect(screen.getByRole("button", { name: "Настроить cookies" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument()
  })
})
