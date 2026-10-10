import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { renderWithProviders } from "@/test/render"
import { ReleaseDialog } from "./ReleaseDialog"

const RELEASE = "0383dadf-2a4e-4d10-a46a-e9e041da8eb3"

describe("ReleaseDialog", () => {
  it("ссылку на исполнителя не принимает, ссылку на релиз отправляет по Enter", async () => {
    const onSubmit = vi.fn()
    renderWithProviders(
      <ReleaseDialog open onOpenChange={() => {}} description="Релиз для группы" pending={false} onSubmit={onSubmit} />,
    )
    const input = screen.getByLabelText("Ссылка или ID релиза")
    await userEvent.type(input, `https://musicbrainz.org/artist/${RELEASE}`)
    expect(screen.getByText(/Нужна ссылка на релиз/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Применить" })).toBeDisabled()
    await userEvent.clear(input)
    await userEvent.type(input, `https://musicbrainz.org/release/${RELEASE}{Enter}`)
    expect(onSubmit).toHaveBeenCalledWith(RELEASE)
  })
})
