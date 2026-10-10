import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { useNavigation } from "@/stores/navigation"
import { renderWithProviders } from "@/test/render"
import { ErrorNotice } from "./ErrorNotice"

const initialNavigation = useNavigation.getState()

beforeEach(() => {
  useNavigation.setState(initialNavigation, true)
})

describe("ErrorNotice", () => {
  it("действие из ошибки ведёт в настройки, повтор вызывает колбэк", async () => {
    const retry = vi.fn()
    const error = new ApiError(422, { code: "sign_in", message: "Нужен вход", action: "enable_cookies" })
    renderWithProviders(<ErrorNotice error={error} onRetry={retry} />)
    expect(screen.getByRole("alert")).toHaveTextContent("Нужен вход")
    await userEvent.click(screen.getByRole("button", { name: "Настроить cookies" }))
    expect(useNavigation.getState()).toMatchObject({ section: "settings", tabs: { settings: "download" } })
    await userEvent.click(screen.getByRole("button", { name: "Повторить" }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it("обычная ошибка без действия", () => {
    renderWithProviders(<ErrorNotice error={new Error("сломалось")} />)
    expect(screen.getByRole("alert")).toHaveTextContent("сломалось")
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
  })
})
