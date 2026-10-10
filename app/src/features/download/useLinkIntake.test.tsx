import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { useNavigation } from "@/stores/navigation"
import { currentView, useDownload } from "./store"
import { useLinkIntake } from "./useLinkIntake"

const initialDownload = useDownload.getState()
const initialNavigation = useNavigation.getState()

function Harness() {
  useLinkIntake()
  return <input aria-label="поле" />
}

function paste(target: EventTarget, text: string): Event {
  const event = new Event("paste", { bubbles: true, cancelable: true })
  Object.defineProperty(event, "clipboardData", { value: { getData: () => text } })
  target.dispatchEvent(event)
  return event
}

beforeEach(() => {
  useDownload.setState(initialDownload, true)
  useNavigation.setState(initialNavigation, true)
})

describe("useLinkIntake", () => {
  it("Ctrl+V вне полей открывает превью ссылки в разделе загрузки", () => {
    useNavigation.setState({ section: "queue" })
    render(<Harness />)
    const event = paste(document.body, "смотри https://youtu.be/abc")
    expect(useNavigation.getState().section).toBe("download")
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/abc" })
    expect(event.defaultPrevented).toBe(true)
  })

  it("вставка в поле ввода остаётся полю", () => {
    render(<Harness />)
    const event = paste(screen.getByLabelText("поле"), "https://youtu.be/abc")
    expect(currentView(useDownload.getState()).kind).toBe("home")
    expect(event.defaultPrevented).toBe(false)
  })

  it("текст без ссылок не перехватывается", () => {
    render(<Harness />)
    const event = paste(document.body, "просто текст")
    expect(event.defaultPrevented).toBe(false)
  })

  it("перетащенная ссылка открывается", () => {
    render(<Harness />)
    const event = new Event("drop", { bubbles: true, cancelable: true })
    Object.defineProperty(event, "dataTransfer", {
      value: {
        types: ["text/uri-list"],
        getData: (type: string) => (type === "text/uri-list" ? "https://youtu.be/xyz" : ""),
      },
    })
    document.body.dispatchEvent(event)
    expect(currentView(useDownload.getState())).toEqual({ kind: "preview", url: "https://youtu.be/xyz" })
    expect(event.defaultPrevented).toBe(true)
  })
})
