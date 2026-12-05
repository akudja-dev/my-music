import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { renderWithProviders } from "@/test/render"
import { ErrorBoundary } from "./ErrorBoundary"

let broken = true

function Screen() {
  if (broken) throw new Error("сломался экран")
  return <p>живой экран</p>
}

afterEach(() => {
  broken = true
  vi.restoreAllMocks()
})

describe("ErrorBoundary", () => {
  it("ошибка экрана не роняет окно: причина и выходы видны", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    renderWithProviders(
      <ErrorBoundary>
        <Screen />
      </ErrorBoundary>,
    )
    expect(screen.getByRole("alert")).toHaveTextContent("сломался экран")
    expect(screen.getByRole("button", { name: "Перезагрузить окно" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть логи" })).toBeInTheDocument()
  })

  it("повтор рисует экран заново, когда причина ушла", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    renderWithProviders(
      <ErrorBoundary>
        <Screen />
      </ErrorBoundary>,
    )
    broken = false
    await userEvent.click(screen.getByRole("button", { name: "Попробовать снова" }))
    expect(screen.getByText("живой экран")).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("без ошибки рисует содержимое", () => {
    broken = false
    renderWithProviders(
      <ErrorBoundary>
        <Screen />
      </ErrorBoundary>,
    )
    expect(screen.getByText("живой экран")).toBeInTheDocument()
  })
})
