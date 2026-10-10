import { screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { mockApi } from "@/test/api"
import { makeGroupFile } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { GroupFiles } from "./GroupFiles"

describe("GroupFiles", () => {
  it("имя, теги или «Без тегов», длительность и прослушивание", () => {
    mockApi({})
    const untagged = makeGroupFile({ path: "C:\\in\\x.mp3", name: "x.mp3", title: null, artist: null, duration: 61 })
    renderWithProviders(<GroupFiles files={[makeGroupFile({ duration: 0 }), untagged]} />)
    const [first, second] = screen.getAllByRole("listitem")
    expect(within(first).getByText("Band · Song")).toBeInTheDocument()
    expect(within(first).getByText("-:--")).toBeInTheDocument()
    expect(within(second).getByText("Без тегов")).toBeInTheDocument()
    expect(within(second).getByText("1:01")).toBeInTheDocument()
    expect(within(first).queryByText("0:00")).not.toBeInTheDocument()
    expect(within(second).getByRole("button", { name: "Слушать: x.mp3" })).toBeEnabled()
  })
})
