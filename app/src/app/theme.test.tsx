import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import { ThemeProvider, useTheme } from "./theme"

function Probe() {
  const { theme, resolved, setTheme } = useTheme()
  return (
    <div>
      <span data-testid="state">{`${theme}/${resolved}`}</span>
      <button type="button" onClick={() => setTheme("light")}>
        light
      </button>
    </div>
  )
}

describe("ThemeProvider", () => {
  it("берёт сохранённую тему и ставит класс dark", () => {
    localStorage.setItem("mymusic-theme", "dark")
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId("state")).toHaveTextContent("dark/dark")
    expect(document.documentElement).toHaveClass("dark")
  })

  it("переключает и запоминает тему", async () => {
    localStorage.setItem("mymusic-theme", "dark")
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    await userEvent.click(screen.getByRole("button", { name: "light" }))
    expect(document.documentElement).not.toHaveClass("dark")
    expect(localStorage.getItem("mymusic-theme")).toBe("light")
  })

  it("системная тема без matchMedia считается тёмной", () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    expect(screen.getByTestId("state")).toHaveTextContent("system/dark")
  })
})
