import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeHistoryItem } from "@/test/fixtures"
import { renderWithProviders } from "@/test/render"
import { HistoryList } from "./HistoryList"

function page(offset: number, count: number) {
  return Array.from({ length: count }, (_, index) =>
    makeHistoryItem({ item_id: `i${offset + index}`, title: `Трек ${offset + index}` }),
  )
}

describe("HistoryList", () => {
  it("подгружает страницы и ищет заново с начала", async () => {
    const requests: URLSearchParams[] = []
    mockApi({
      "GET /api/history": ({ url }) => {
        requests.push(url.searchParams)
        if (url.searchParams.get("q")) return [makeHistoryItem({ item_id: "found", title: "Найденный" })]
        return Number(url.searchParams.get("offset")) === 0 ? page(0, 50) : page(50, 10)
      },
    })
    renderWithProviders(<HistoryList />)
    expect(await screen.findByText("Трек 0")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Показать ещё" }))
    expect(await screen.findByText("Трек 59")).toBeInTheDocument()
    expect(requests.at(-1)?.get("offset")).toBe("50")
    expect(screen.queryByRole("button", { name: "Показать ещё" })).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText("Поиск по истории"), "Найд")
    expect(await screen.findByText("Найденный")).toBeInTheDocument()
    expect(requests.at(-1)?.get("q")).toBe("Найд")
    expect(requests.at(-1)?.get("offset")).toBe("0")
  })

  it("удалённый файл помечен и не предлагает послушать", async () => {
    mockApi({ "GET /api/history": () => [makeHistoryItem({ exists: false, title: "Пропавший" })] })
    renderWithProviders(<HistoryList />)
    expect(await screen.findByText("Пропавший")).toBeInTheDocument()
    expect(screen.getByText(/^Файла больше нет/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Слушать/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Открыть источник" })).toBeInTheDocument()
  })

  it("пустая история", async () => {
    mockApi({ "GET /api/history": () => [] })
    renderWithProviders(<HistoryList />)
    await vi.waitFor(() => expect(screen.getByText("Здесь появится всё скачанное")).toBeInTheDocument())
  })
})
