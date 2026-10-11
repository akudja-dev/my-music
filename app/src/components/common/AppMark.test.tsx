import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { AppMark } from "./AppMark"

describe("AppMark", () => {
  it("знак приложения берётся из того же рисунка, что иконка", () => {
    const { container } = render(<AppMark className="size-10" />)
    const image = container.querySelector("img")
    expect(image).toHaveAttribute("aria-hidden", "true")
    expect(image).toHaveClass("size-10")
    expect(image?.getAttribute("src")).toMatch(/app-mark\.svg|^data:image\/svg/)
  })
})
