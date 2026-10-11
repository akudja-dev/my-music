import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import { mockApi } from "@/test/api"
import { createTestClient, renderWithProviders } from "@/test/render"
import { KeysSection } from "./KeysSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function setup(routes: Parameters<typeof mockApi>[0] = {}) {
  let status = { lastfm_api_key: true, acoustid_api_key: false }
  const api = mockApi({
    "PUT /api/secrets": ({ body }) => {
      for (const [name, value] of Object.entries(body as Record<string, string | null>)) {
        status = { ...status, [name]: Boolean(value) }
      }
      return status
    },
    "GET /api/secrets/env-candidate": () => ({ path: null }),
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.secrets, status)
  renderWithProviders(<KeysSection />, client)
  return api
}

const secretPuts = (api: ReturnType<typeof mockApi>) =>
  api.calls.filter((call) => call.method === "PUT" && call.path === "/api/secrets").map((call) => call.body)

describe("KeysSection", () => {
  it("ключ сохраняется и удаляется, значение не остаётся в поле", async () => {
    const api = setup()
    const acoustid = screen.getByLabelText("AcoustID API key")
    expect(acoustid).toHaveAttribute("type", "password")
    await userEvent.type(acoustid, "abc123")
    await userEvent.click(within(screen.getByRole("form", { name: "Новое значение AcoustID API key" })).getByRole("button", { name: "Сохранить" }))
    await vi.waitFor(() => expect(acoustid).toHaveValue(""))
    expect(toast.success).toHaveBeenCalledWith("AcoustID API key сохранён")
    expect(screen.getAllByText("Задан")).toHaveLength(2)
    await userEvent.click(screen.getByRole("button", { name: "Удалить Last.fm API key" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Last.fm API key удалён"))
    expect(secretPuts(api)).toEqual([{ acoustid_api_key: "abc123" }, { lastfm_api_key: null }])
  })

  it("проверка ключей показывает итог по каждому", async () => {
    setup({ "POST /api/secrets/verify": () => ({ lastfm: "ok", acoustid: "missing" }) })
    await userEvent.click(screen.getByRole("button", { name: "Проверить ключи" }))
    expect(await screen.findByText("Ключ работает")).toBeInTheDocument()
    expect(screen.getByText("Ключ не задан")).toBeInTheDocument()
  })

  it("импорт из найденного .env", async () => {
    const api = setup({
      "GET /api/secrets/env-candidate": () => ({ path: "E:\\music-files-app\\.env" }),
      "POST /api/secrets/import-env": () => ({
        imported: ["lastfm_api_key", "acoustid_api_key"],
        status: { lastfm_api_key: true, acoustid_api_key: true },
      }),
    })
    expect(await screen.findByText("E:\\music-files-app\\.env")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Импортировать" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Импортировано ключей: 2"))
    expect(api.calls.find((call) => call.path === "/api/secrets/import-env")?.body).toEqual({
      path: "E:\\music-files-app\\.env",
    })
    expect(screen.getAllByText("Задан")).toHaveLength(2)
  })
})
