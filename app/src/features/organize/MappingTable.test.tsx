import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { makeCandidate, makeGroupFile, makeTrackRef } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { MappingTable } from "./MappingTable"

describe("MappingTable", () => {
  it("подсвечивает далёкую длительность, несопоставленный файл и трек без файла", () => {
    const files = [makeGroupFile({ path: "a", name: "a.mp3" }), makeGroupFile({ path: "b", name: "b.mp3" })]
    const candidate = makeCandidate({
      tracks: [
        makeTrackRef({ title: "One" }),
        makeTrackRef({ position: 2, title: "Two" }),
        makeTrackRef({ position: 3, title: "Three" }),
      ],
      mapping: [{ file_index: 0, track_index: 0, duration_diff: -12 }],
    })
    renderWithProviders(<MappingTable files={files} candidate={candidate} />)
    const [, first, second] = screen.getAllByRole("row")
    expect(within(first).getByText("1. One")).toBeInTheDocument()
    expect(within(first).getByText(/^-12.с$/)).toBeInTheDocument()
    expect(within(first).getByLabelText("Расхождение больше 7 с")).toBeInTheDocument()
    expect(within(second).getByText("Не сопоставлен")).toBeInTheDocument()
    expect(screen.getByText("Без файла: 2. Two, 3. Three")).toBeInTheDocument()
  })

  it("длинный список треков без файла сокращается", () => {
    const tracks = Array.from({ length: 8 }, (_, index) => makeTrackRef({ position: index + 1, title: `T${index + 1}` }))
    const candidate = makeCandidate({ tracks, mapping: [{ file_index: 0, track_index: 0, duration_diff: 0 }] })
    renderWithProviders(<MappingTable files={[makeGroupFile()]} candidate={candidate} />)
    expect(screen.getByText("Без файла (7): 2. T2, 3. T3, 4. T4, 5. T5, 6. T6 и ещё 2")).toBeInTheDocument()
  })
})
