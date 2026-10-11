import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { useRunClock } from "@/stores/runClock"
import { makeGroup, makeRun } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { RunProgress } from "./RunProgress"

beforeEach(() => {
  useRunClock.setState({ clocks: {} })
})

describe("RunProgress", () => {
  it("стадии, «N из M», оставшееся время и «Прервать»", async () => {
    const onCancel = vi.fn()
    useRunClock.setState({ clocks: { run1: { stage: "identify", startedAt: 0, from: 0, eta: 95 } } })
    const run = makeRun({ stage: "identify", current: 3, total: 12, groups: [makeGroup()] })
    renderWithProviders(<RunProgress run={run} canceling={false} onCancel={onCancel} />)
    expect(screen.getByText("Опознание и план").closest("li")).toHaveAttribute("aria-current", "step")
    expect(screen.getByText("3 из 12")).toBeInTheDocument()
    expect(screen.getByText("осталось ~1:35")).toBeInTheDocument()
    expect(screen.getByText("Групп разобрано: 1")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Прервать" }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it("пока файлы не посчитаны, «N из M» нет", () => {
    renderWithProviders(<RunProgress run={makeRun({ stage: null, total: null })} canceling onCancel={() => {}} />)
    expect(screen.getByText("Считаю файлы...")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Прерываю..." })).toBeDisabled()
  })
})
