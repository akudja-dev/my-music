import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { CommitInput } from "./CommitInput"

const needsScheme = (text: string) => (text && !text.includes("://") ? "Нужна схема" : null)

describe("CommitInput", () => {
  it("ошибка без сохранения, Esc возвращает, уход фокуса сохраняет", async () => {
    const onCommit = vi.fn(async () => true)
    render(<CommitInput label="Прокси" value="" validate={needsScheme} onCommit={onCommit} />)
    const input = screen.getByRole("textbox", { name: "Прокси" })
    await userEvent.type(input, "localhost:8080{Enter}")
    expect(screen.getByText("Нужна схема")).toBeInTheDocument()
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(onCommit).not.toHaveBeenCalled()
    await userEvent.keyboard("{Escape}")
    expect(input).toHaveValue("")
    expect(screen.queryByText("Нужна схема")).not.toBeInTheDocument()
    await userEvent.type(input, "  http://proxy:3128 ")
    await userEvent.tab()
    expect(onCommit).toHaveBeenCalledWith("http://proxy:3128")
  })

  it("Enter сохраняет, то же значение не сохраняется второй раз", async () => {
    const onCommit = vi.fn(async () => true)
    render(<CommitInput label="Скорость" value="2M" onCommit={onCommit} />)
    const input = screen.getByRole("textbox", { name: "Скорость" })
    await userEvent.type(input, "{Enter}")
    expect(onCommit).not.toHaveBeenCalled()
    await userEvent.clear(input)
    await userEvent.type(input, "500K{Enter}")
    expect(onCommit).toHaveBeenCalledWith("500K")
  })

  it("новое значение снаружи заменяет черновик", () => {
    const { rerender } = render(<CommitInput label="Почта" value="a@b.c" onCommit={vi.fn(async () => true)} />)
    rerender(<CommitInput label="Почта" value="me@example.com" onCommit={vi.fn(async () => true)} />)
    expect(screen.getByRole("textbox", { name: "Почта" })).toHaveValue("me@example.com")
  })
})
