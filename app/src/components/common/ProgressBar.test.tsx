import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ProgressBar } from "./ProgressBar"

describe("ProgressBar", () => {
  it("ограничивает значение и двигает полосу через transform", () => {
    render(<ProgressBar value={1.7} label="Загрузка" />)
    const bar = screen.getByRole("progressbar", { name: "Загрузка" })
    expect(bar).toHaveAttribute("aria-valuenow", "100")
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe("translateX(0%)")
  })

  it("NaN считается нулём", () => {
    render(<ProgressBar value={Number.NaN} label="Пусто" />)
    const bar = screen.getByRole("progressbar", { name: "Пусто" })
    expect(bar).toHaveAttribute("aria-valuenow", "0")
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe("translateX(-100%)")
  })
})
