import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import type { TemplateName, TemplatePreview, TemplateSet } from "@/api/settings"
import { mockApi } from "@/test/api"
import { renderWithProviders } from "@/test/render"
import { DEFAULT_TEMPLATES } from "./labels"
import { TemplateEditor } from "./TemplateEditor"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const EXAMPLES: TemplatePreview["examples"] = [
  { kind: "album", path: "Pink Floyd\\Animals (1977)\\02 - Dogs.flac" },
  { kind: "multidisc", path: "The Beatles\\The Beatles (1968)\\2-01 - Birthday.flac" },
  { kind: "compilation", path: "Various Artists\\Hits of the 80s (2005)\\03 - Take On Me.mp3" },
  { kind: "loose", path: "Daft Punk\\Singles\\Daft Punk - One More Time.opus" },
]

/** Подменный пример: незакрытая скобка даёт ошибку шаблона и пустые пути. */
function previewFor(body: TemplateSet): TemplatePreview {
  const names = Object.keys(body) as TemplateName[]
  const broken = names.filter((name) => body[name].split("{").length !== body[name].split("}").length)
  return {
    problems: broken.map((name) => ({
      template: name,
      level: "error",
      message: "фигурные скобки не закрыты: у каждой { должна быть пара }",
    })),
    examples: EXAMPLES.map((example) => ({ ...example, path: broken.length ? null : example.path })),
  }
}

function setup(saved: TemplateSet = DEFAULT_TEMPLATES) {
  const api = mockApi({
    "POST /api/library/preview": ({ body }) => previewFor(body as TemplateSet),
    "PUT /api/settings": () => ({}),
  })
  renderWithProviders(<TemplateEditor saved={saved} />)
  return api
}

describe("TemplateEditor", () => {
  it("живой пример; сломанный шаблон показывает ошибку и не даёт сохранить", async () => {
    setup()
    expect(await screen.findByText("Pink Floyd / Animals (1977) / 02 - Dogs.flac")).toBeInTheDocument()
    const track = screen.getByLabelText("Файл трека")
    await userEvent.clear(track)
    await userEvent.type(track, "{{track:02d} - {{title")
    expect(await screen.findByText("Фигурные скобки не закрыты: у каждой { должна быть пара }")).toBeInTheDocument()
    expect(track).toHaveAttribute("aria-invalid", "true")
    expect(screen.getAllByText("исправьте ошибку в шаблоне")).toHaveLength(4)
    expect(screen.getByRole("button", { name: "Сохранить шаблоны" })).toBeDisabled()
  })

  it("чипы вставляют поля под курсор, сохранение отправляет все шаблоны", async () => {
    const api = setup()
    const loose = screen.getByLabelText("Файл сингла")
    await userEvent.clear(loose)
    await userEvent.click(screen.getByRole("button", { name: "Вставить поле: Название трека" }))
    await userEvent.type(loose, " (")
    await userEvent.click(screen.getByRole("button", { name: "Вставить поле: Исполнитель трека" }))
    await userEvent.type(loose, ")")
    expect(loose).toHaveValue("{title} ({artist})")
    const save = screen.getByRole("button", { name: "Сохранить шаблоны" })
    await vi.waitFor(() => expect(save).toBeEnabled())
    await userEvent.click(save)
    await vi.waitFor(() =>
      expect(api.calls.find((call) => call.method === "PUT")?.body).toEqual({
        library: { ...DEFAULT_TEMPLATES, loose_file: "{title} ({artist})" },
      }),
    )
    expect(toast.success).toHaveBeenCalledWith("Шаблоны путей сохранены")
  })

  it("стандартные шаблоны и отмена изменений", async () => {
    setup({ ...DEFAULT_TEMPLATES, loose_dir: "Singles" })
    const looseDir = screen.getByLabelText("Папка синглов")
    expect(looseDir).toHaveValue("Singles")
    expect(screen.getByRole("button", { name: "Отменить изменения" })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: "Стандартные" }))
    expect(looseDir).toHaveValue("{albumartist}/Singles")
    await userEvent.click(screen.getByRole("button", { name: "Отменить изменения" }))
    expect(looseDir).toHaveValue("Singles")
  })
})
