import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { useConnection } from "@/stores/connection"
import { renderWithProviders } from "@/test/render"
import { ConnectionBanner, bannerView } from "./ConnectionBanner"

const ready = { state: "ready", port: 1, pid: 1 } as const
const initial = useConnection.getState()

beforeEach(() => {
  useConnection.setState(initial, true)
})

describe("bannerView", () => {
  it("сбой запуска: ошибка с действиями", () => {
    expect(bannerView({ state: "failed", message: "код 1" }, "idle", false, false)).toEqual({
      tone: "error",
      message: "Сервис не запускается: код 1",
      actions: true,
    })
  })
  it("перезапуск после падения", () => {
    expect(bannerView({ state: "restarting", attempt: 1, message: "упал" }, "closed", true, false)?.message).toBe(
      "Соединение потеряно, перезапускаю сервис...",
    )
  })
  it("первый запуск молчит, пока не затянулся", () => {
    expect(bannerView({ state: "starting" }, "idle", false, false)).toBeNull()
    expect(bannerView({ state: "starting" }, "idle", false, true)?.tone).toBe("info")
  })
  it("обрыв WebSocket при живом сервисе", () => {
    expect(bannerView(ready, "connecting", true, false)?.message).toBe("Соединение потеряно, переподключаюсь...")
    expect(bannerView(ready, "connecting", false, false)).toBeNull()
    expect(bannerView(ready, "open", true, false)).toBeNull()
  })
})

describe("ConnectionBanner", () => {
  it("при сбое предлагает логи и перезапуск", () => {
    useConnection.setState({ backend: { state: "failed", message: "нет python" } })
    renderWithProviders(<ConnectionBanner />)
    expect(screen.getByRole("alert")).toHaveTextContent("нет python")
    expect(screen.getByRole("button", { name: "Открыть логи" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Перезапустить" })).toBeInTheDocument()
  })

  it("в норме ничего не показывает", () => {
    useConnection.setState({ backend: ready, socket: "open", everConnected: true })
    const { container } = renderWithProviders(<ConnectionBanner />)
    expect(container).toBeEmptyDOMElement()
  })
})
