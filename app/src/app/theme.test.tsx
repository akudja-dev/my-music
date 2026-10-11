import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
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

  it("смена темы не анимирует цвета", async () => {
    localStorage.setItem("mymusic-theme", "dark")
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    )
    await new Promise((resolve) => setTimeout(resolve, 20))
    fireEvent.click(screen.getByRole("button", { name: "light" }))
    expect(document.head.querySelector("style[data-theme-switch]")?.textContent).toContain("transition: none")
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(document.head.querySelector("style[data-theme-switch]")).toBeNull()
  })

  it("системная тема следует за Windows без перезапуска", () => {
    const listeners = new Set<() => void>()
    const query = {
      matches: false,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }
    vi.stubGlobal("matchMedia", () => query)
    try {
      render(
        <ThemeProvider>
          <Probe />
        </ThemeProvider>,
      )
      expect(screen.getByTestId("state")).toHaveTextContent("system/light")
      query.matches = true
      act(() => listeners.forEach((listener) => listener()))
      expect(screen.getByTestId("state")).toHaveTextContent("system/dark")
      expect(document.documentElement).toHaveClass("dark")
    } finally {
      vi.unstubAllGlobals()
    }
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
