import { createEvent, fireEvent, render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { isEditableTarget, matchHotkey, useHotkeys } from "./useHotkeys"

const key = (init: KeyboardEventInit) => new KeyboardEvent("keydown", init)

describe("matchHotkey", () => {
  it("Ctrl+K в русской раскладке", () => {
    expect(matchHotkey(key({ code: "KeyK", key: "л", ctrlKey: true }), "mod+KeyK")).toBe(true)
  })
  it("лишний или недостающий модификатор не совпадает", () => {
    expect(matchHotkey(key({ code: "KeyK", ctrlKey: true, shiftKey: true }), "mod+KeyK")).toBe(false)
    expect(matchHotkey(key({ code: "KeyK" }), "mod+KeyK")).toBe(false)
  })
  it("простая клавиша", () => {
    expect(matchHotkey(key({ code: "KeyS", key: "ы" }), "KeyS")).toBe(true)
  })
})

describe("isEditableTarget", () => {
  it("поля ввода, но не флажки и кнопки", () => {
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true)
    expect(isEditableTarget(Object.assign(document.createElement("input"), { type: "text" }))).toBe(true)
    expect(isEditableTarget(Object.assign(document.createElement("input"), { type: "checkbox" }))).toBe(false)
    expect(isEditableTarget(document.createElement("button"))).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })
})

function Harness({ onSave, onPalette }: { onSave: () => void; onPalette: () => void }) {
  useHotkeys({ KeyS: onSave, "mod+KeyK": onPalette })
  return <input aria-label="поле" />
}

describe("useHotkeys", () => {
  it("буквы в поле ввода отдаются тексту, Ctrl-сочетания работают везде", () => {
    const onSave = vi.fn()
    const onPalette = vi.fn()
    const { getByLabelText } = render(<Harness onSave={onSave} onPalette={onPalette} />)
    const input = getByLabelText("поле")
    fireEvent.keyDown(input, { code: "KeyS", key: "s" })
    fireEvent.keyDown(input, { code: "KeyK", key: "k", ctrlKey: true })
    expect(onSave).not.toHaveBeenCalled()
    expect(onPalette).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { code: "KeyS", key: "s" })
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it("обработчик, вернувший false, отдаёт клавишу браузеру", () => {
    function Declining() {
      useHotkeys({ KeyS: () => false })
      return null
    }
    render(<Declining />)
    const event = createEvent.keyDown(document.body, { code: "KeyS", key: "s" })
    fireEvent(document.body, event)
    expect(event.defaultPrevented).toBe(false)
  })
})
