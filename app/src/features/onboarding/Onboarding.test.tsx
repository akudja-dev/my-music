import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { Screens } from "@/app/Screens"
import { useNavigation } from "@/stores/navigation"
import { mockApi } from "@/test/api"
import { makeSettings, makeTools } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const FIRST_RUN = makeSettings({
  onboarded: false,
  library: { ...makeSettings().library, root: null },
  organize: { ...makeSettings().organize, contact_email: "" },
})

interface Patch {
  onboarded?: boolean
  library?: Partial<Settings["library"]>
  organize?: Partial<Settings["organize"]>
}

function setup(settings: Settings = FIRST_RUN) {
  let current = settings
  const api = mockApi({
    "PUT /api/settings": ({ body }) => {
      const patch = body as Patch
      current = {
        ...current,
        onboarded: patch.onboarded ?? current.onboarded,
        library: { ...current.library, ...patch.library },
        organize: { ...current.organize, ...patch.organize },
      }
      return current
    },
    "GET /api/onboarding/suggestions": () => ({
      library_root: "C:\\Users\\me\\Music",
      env_file: null,
      contact_email: "me@example.com",
    }),
    "GET /api/secrets/status": () => ({ lastfm_api_key: false, acoustid_api_key: false }),
    "GET /api/secrets/env-candidate": () => ({ path: null }),
    "GET /api/tools": () => makeTools(),
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, settings)
  renderWithProviders(<Screens />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("Onboarding", () => {
  it("библиотека, ключи, инструменты, затем приложение", async () => {
    const api = setup()
    expect(screen.getByRole("heading", { name: "Добро пожаловать в My Music" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Поиск и команды/ })).not.toBeInTheDocument()
    await userEvent.click(await screen.findByRole("button", { name: "Использовать её" }))
    await vi.waitFor(() =>
      expect(puts(api)).toEqual([
        { library: { root: "C:\\Users\\me\\Music" }, organize: { contact_email: "me@example.com" } },
      ]),
    )
    expect(await screen.findByText("Папка библиотеки выбрана")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Далее" }))
    expect(screen.getByRole("region", { name: "Ключи" })).toBeInTheDocument()
    expect(await screen.findByLabelText("Last.fm API key")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Далее" }))
    expect(await screen.findByRole("group", { name: "fpcalc" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Начать работу" }))
    await vi.waitFor(() => expect(puts(api).at(-1)).toEqual({ onboarded: true }))
    expect(await screen.findByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })

  it("всё пропущено: мастер закрывается, библиотека не выбрана", async () => {
    const api = setup()
    await userEvent.click(screen.getByRole("button", { name: "Пропустить настройку" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ onboarded: true }]))
    expect(await screen.findByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })

  it("палитра, вызванная в мастере, не всплывает после него", async () => {
    const api = setup()
    useNavigation.setState({ paletteOpen: true })
    await userEvent.click(screen.getByRole("button", { name: "Пропустить настройку" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ onboarded: true }]))
    expect(useNavigation.getState().paletteOpen).toBe(false)
  })

  it("пройденный мастер больше не показывается", () => {
    setup(makeSettings())
    expect(screen.queryByText("Добро пожаловать в My Music")).not.toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
  })
})
