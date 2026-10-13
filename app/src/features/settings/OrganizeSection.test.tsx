import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeSettings, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { OrganizeSection } from "./OrganizeSection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function setup(routes: Parameters<typeof mockApi>[0] = {}) {
  let current = makeSettings()
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as { organize?: Partial<Settings["organize"]> }
      current = { ...current, organize: { ...current.organize, ...patch.organize } }
      return current
    },
    ...routes,
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, current)
  client.setQueryData(keys.secrets, { lastfm_api_key: false, acoustid_api_key: false })
  client.setQueryData(keys.tools, makeTools())
  renderWithProviders(<OrganizeSection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

beforeEach(() => {
  useNavigation.setState({ section: "settings", tabs: { settings: "organize" } })
})

describe("OrganizeSection", () => {
  it("переключатели, пороги и размер обложек сохраняются сразу", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("switch", { name: "Организовать автоматически" }))
    screen.getByRole("slider", { name: "Применять сразу" }).focus()
    await userEvent.keyboard("{ArrowLeft}")
    const max = screen.getByRole("radiogroup", { name: "Максимальный размер обложки" })
    await userEvent.click(within(max).getByRole("radio", { name: "1500" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { organize: { auto_organize: false } },
        { organize: { auto_accept: 0.84, ask_below: 0.55 } },
        { organize: { cover_max_size: 1500 } },
      ]),
    )
    expect(screen.getByText("Совпадение от 84%: файлы сразу уезжают в библиотеку")).toBeInTheDocument()
    const min = screen.getByRole("radiogroup", { name: "Минимальный размер обложки" })
    expect(within(min).getByRole("radio", { name: "1000" })).toBeEnabled()
  })

  it("фото исполнителя в файлах включается отдельно и объясняет, где его видно", async () => {
    const api = setup()
    expect(screen.getByText(/показывают foobar2000, MusicBee и Mp3tag/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("switch", { name: "Фото исполнителя в файлах" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ organize: { embed_artist_image: true } }]))
  })

  it("Cover Art Archive выключается там, где archive.org не открывается", async () => {
    const api = setup()
    expect(screen.getByText(/Хранятся на archive\.org/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("switch", { name: "Cover Art Archive" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ organize: { cover_art_archive: false } }]))
  })

  it("подсказки ведут к ключам и инструментам", async () => {
    setup()
    expect(screen.getByText(/Нужен ключ Last\.fm/)).toBeInTheDocument()
    expect(screen.getByText(/Сейчас недоступно: нет ключа AcoustID и нет fpcalc/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Установить fpcalc" }))
    expect(useNavigation.getState().tabs.settings).toBe("tools")
  })

  it("почта для MusicBrainz проверяется до сохранения", async () => {
    const api = setup()
    const email = screen.getByRole("textbox", { name: "Почта для MusicBrainz" })
    await userEvent.type(email, "me@{Enter}")
    expect(screen.getByText("Почта вида name@example.com")).toBeInTheDocument()
    await userEvent.clear(email)
    await userEvent.type(email, "me@example.com{Enter}")
    await vi.waitFor(() => expect(puts(api)).toEqual([{ organize: { contact_email: "me@example.com" } }]))
  })

  it("запомненные решения забываются после подтверждения", async () => {
    const api = setup({ "POST /api/organize/choices/clear": () => ({ removed: 3 }) })
    await userEvent.click(screen.getByRole("button", { name: "Забыть..." }))
    const dialog = await screen.findByRole("alertdialog")
    await userEvent.click(within(dialog).getByRole("button", { name: "Забыть" }))
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Забыто: 3 решения"))
    expect(api.calls.some((call) => call.path === "/api/organize/choices/clear")).toBe(true)
  })
})
