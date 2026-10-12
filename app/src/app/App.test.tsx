import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { App } from "./App"

describe("App", () => {
  it("без адреса сервиса показывает ошибку и экран загрузки", async () => {
    render(<App />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Сервис не запускается")
    expect(screen.getByRole("heading", { name: "Загрузка" })).toBeInTheDocument()
    expect(document.documentElement.dataset.shell).toBeUndefined()
  })
})
