import { screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { keys } from "@/api/queries"
import { makeJob } from "@/test/fixtures"
import { createTestClient, renderWithProviders } from "@/test/render"
import { ActivityIndicator, activitySummary } from "./ActivityIndicator"

describe("activitySummary", () => {
  it("средний прогресс активных заданий", () => {
    expect(activitySummary([makeJob({ progress: 0.2 }), makeJob({ id: "b", progress: 0.8 })])).toEqual({
      count: 2,
      progress: 0.5,
    })
    expect(activitySummary([])).toEqual({ count: 0, progress: 0 })
  })
})

describe("ActivityIndicator", () => {
  it("показывает число заданий и процент", () => {
    const client = createTestClient()
    client.setQueryData(keys.activeJobs, [
      makeJob({ id: "a", state: "running", progress: 0.2 }),
      makeJob({ id: "b", state: "queued", progress: 0.8 }),
    ])
    renderWithProviders(<ActivityIndicator />, client)
    expect(screen.getByRole("button", { name: "Загрузки: 2 задания, 50%" })).toBeInTheDocument()
  })

  it("без активных заданий скрыт", () => {
    const { container } = renderWithProviders(<ActivityIndicator />)
    expect(container).toBeEmptyDOMElement()
  })
})
