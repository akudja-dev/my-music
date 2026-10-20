import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { afterEach, describe, expect, it, vi } from "vitest"
import { keys } from "@/api/queries"
import type { Settings } from "@/api/types"
import { mockApi } from "@/test/api"
import { makeSettings } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { LibrarySection } from "./LibrarySection"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

type Handler = Parameters<typeof mockApi>[0][string]

const reject = (detail: string) =>
  new Response(JSON.stringify({ detail }), { status: 422, headers: { "Content-Type": "application/json" } })

const STATUS = {
  root: "\\\\nas\\Music",
  state: "ready",
  tracks: 3,
  scanned_at: null,
  progress: null,
  total: null,
  message: null,
}

function setup(settings: Settings = makeSettings(), put?: Handler, status: object = STATUS) {
  const api = mockApi({
    "GET /api/collection": () => status,
    "POST /api/collection/rescan": () => ({ ...STATUS, state: "scanning" }),
    "POST /api/library/preview": () => ({ examples: [], problems: [] }),
    "PUT /api/settings":
      put ??
      (({ body }) => {
        const patch = body as { library?: Partial<Settings["library"]> }
        return { ...settings, library: { ...settings.library, ...patch.library } }
      }),
  })
  const client = createTestClient()
  client.setQueryData(keys.settings, settings)
  renderWithProviders(<LibrarySection />, client)
  return api
}

const puts = (api: ReturnType<typeof mockApi>) => api.calls.filter((call) => call.method === "PUT").map((call) => call.body)

afterEach(() => {
  vi.restoreAllMocks()
})

describe("LibrarySection", () => {
  it("папка библиотеки выбирается и сохраняется", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("D:\\Music")
    const api = setup()
    expect(screen.getByText("C:\\Music")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Изменить..." }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ library: { root: "D:\\Music" } }]))
    expect(toast.success).toHaveBeenCalledWith("Папка библиотеки сохранена")
    expect(await screen.findByText("D:\\Music")).toBeInTheDocument()
  })

  it("отказ бэкенда виден в тосте", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("D:\\Nope")
    setup(makeSettings(), () => reject("Папка библиотеки не найдена: D:\\Nope"))
    await userEvent.click(screen.getByRole("button", { name: "Изменить..." }))
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("Папка библиотеки не найдена: D:\\Nope"))
  })

  it("без папки библиотеки раздел прямо говорит об этом", () => {
    setup(makeSettings({ library: { ...makeSettings().library, root: null } }))
    expect(screen.getByText("Не выбрана: загрузки ждут во входящих, а организация недоступна")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Выбрать..." })).toBeInTheDocument()
  })

  it("имя папки входящих проверяется до сохранения", async () => {
    const api = setup()
    expect(screen.getByText("Новые загрузки ждут здесь: C:\\Music\\_inbox")).toBeInTheDocument()
    const input = screen.getByRole("textbox", { name: "Папка входящих" })
    await userEvent.clear(input)
    await userEvent.type(input, "in/box{Enter}")
    expect(screen.getByText('Без символов \\ / : * ? " < > |')).toBeInTheDocument()
    expect(puts(api)).toEqual([])
    await userEvent.clear(input)
    await userEvent.type(input, "_Входящие{Enter}")
    await vi.waitFor(() => expect(puts(api)).toEqual([{ library: { inbox_name: "_Входящие" } }]))
  })

  it("медиатека вписывается путём, в том числе сетевым", async () => {
    const api = setup()
    expect(screen.getByText(/Не задана: разобранное остаётся в папке библиотеки/)).toBeInTheDocument()
    const input = screen.getByRole("textbox", { name: "Папка медиатеки" })
    await userEvent.type(input, "Music{Enter}")
    expect(screen.getByText("Нужен полный путь: D:\\Music или \\\\сервер\\папка")).toBeInTheDocument()
    expect(puts(api)).toEqual([])
    await userEvent.clear(input)
    await userEvent.type(input, "\\\\nas\\Music{Enter}")
    await vi.waitFor(() => expect(puts(api)).toEqual([{ library: { collection: "\\\\nas\\Music" } }]))
    expect(toast.success).toHaveBeenCalledWith("Медиатека сохранена")
    expect(await screen.findByText("В медиатеке 3 трека")).toBeInTheDocument()
  })

  it("медиатека выбирается диалогом и отключается пустым путём", async () => {
    vi.spyOn(window, "prompt").mockReturnValue("E:\\Collection")
    const settings = makeSettings({ library: { ...makeSettings().library, collection: "\\\\nas\\Music" } })
    const api = setup(settings)
    await userEvent.click(screen.getByRole("button", { name: "Выбрать папку медиатеки" }))
    await vi.waitFor(() => expect(puts(api)).toEqual([{ library: { collection: "E:\\Collection" } }]))
    await userEvent.clear(screen.getByRole("textbox", { name: "Папка медиатеки" }))
    await userEvent.tab()
    await vi.waitFor(() => expect(puts(api)).toContainEqual({ library: { collection: null } }))
    expect(toast.success).toHaveBeenCalledWith("Медиатека отключена")
  })

  it("недоступная медиатека и повторное чтение", async () => {
    const settings = makeSettings({ library: { ...makeSettings().library, collection: "\\\\nas\\Music" } })
    const api = setup(settings, undefined, { ...STATUS, state: "unavailable", message: "Медиатека не отвечает: \\\\nas\\Music" })
    expect(await screen.findByText("Медиатека не отвечает: \\\\nas\\Music")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Перечитать медиатеку" }))
    await vi.waitFor(() => expect(api.calls.some((call) => call.path === "/api/collection/rescan")).toBe(true))
    expect(await screen.findByText("Читаю медиатеку")).toBeInTheDocument()
  })
})
