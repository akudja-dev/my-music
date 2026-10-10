import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeCandidate } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { CandidateCard } from "./CandidateCard"

describe("CandidateCard", () => {
  it("релиз с фактами и клавишей, выбор нажатием, разбивка скора", async () => {
    const onSelect = vi.fn()
    const candidate = makeCandidate({
      title: "Animals",
      artist: "Pink Floyd",
      year: 2011,
      original_year: 1977,
      score: 0.72,
      breakdown: { titles: 0.9, bonus: -0.05 },
    })
    renderWithProviders(<CandidateCard candidate={candidate} index={1} selected={false} onSelect={onSelect} />)
    const choose = screen.getByRole("button", { pressed: false })
    expect(choose).toHaveTextContent("2")
    expect(choose).toHaveTextContent("Animals")
    expect(choose).toHaveTextContent("2011 (оригинал 1977) · GB · Альбом · Официальный · 10 треков")
    await userEvent.click(choose)
    expect(onSelect).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole("button", { name: "Совпадение 72%, спорно: разбивка" }))
    expect(await screen.findByText("Названия треков")).toBeInTheDocument()
    expect(screen.getByText("-5%")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть в MusicBrainz" })).toBeInTheDocument()
  })

  it("обложка кандидата берётся через бэкенд", () => {
    mockApi({})
    const { container } = renderWithProviders(
      <CandidateCard candidate={makeCandidate()} index={0} selected={false} onSelect={() => {}} />,
    )
    expect(container.querySelector("img")?.getAttribute("src")).toContain(
      "/api/covers/release/r1?artist=Band&album=Album",
    )
  })

  it("выбранный кандидат отмечен для экранных дикторов", () => {
    renderWithProviders(<CandidateCard candidate={makeCandidate()} index={0} selected onSelect={() => {}} />)
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent("Album")
  })
})
