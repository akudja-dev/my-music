import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { makeItem, makeJob } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { JobItems } from "./JobItems"

describe("JobItems", () => {
  it("нумерует треки по порядку в задании, номер трека в альбоме важнее", () => {
    const tags = makeItem().tags
    const items = [
      makeItem({ id: "a", idx: 1, tags: { ...tags, title: "Первый" } }),
      makeItem({ id: "b", idx: 2, tags: { ...tags, title: "Второй" } }),
      makeItem({ id: "c", idx: 3, tags: { ...tags, title: "Из альбома", tracknumber: 7 } }),
    ]
    renderWithProviders(<JobItems job={makeJob({ kind: "playlist", items })} />)
    const numbers = screen.getAllByRole("listitem").map((row) => row.textContent?.match(/^\d+/)?.[0])
    expect(numbers).toEqual(["1", "2", "7"])
  })
})
