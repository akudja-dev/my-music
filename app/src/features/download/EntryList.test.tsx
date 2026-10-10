import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { makeEntry } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { EntryList } from "./EntryList"

function entries(count: number) {
  return Array.from({ length: count }, (_, index) =>
    makeEntry({ id: `e${index}`, tags: { ...makeEntry().tags, title: `Трек ${index + 1}` } }),
  )
}

describe("EntryList", () => {
  it("короткий список рисуется целиком", () => {
    renderWithProviders(<EntryList entries={entries(12)} selection={new Set()} onToggle={() => undefined} probeId="p" />)
    expect(screen.getAllByRole("listitem")).toHaveLength(12)
  })

  it("длинный плейлист виртуализируется и не рисует все строки", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(520)
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(800)
    renderWithProviders(<EntryList entries={entries(500)} selection={new Set()} onToggle={() => undefined} probeId="p" />)
    const rows = screen.getAllByRole("listitem")
    expect(rows.length).toBeGreaterThan(5)
    expect(rows.length).toBeLessThan(40)
    expect(screen.getByRole("checkbox", { name: "Трек 1" })).toBeInTheDocument()
  })
})
