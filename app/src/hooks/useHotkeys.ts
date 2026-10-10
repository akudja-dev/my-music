import { useEffect, useLayoutEffect, useRef } from "react"

const NON_TEXT_INPUTS = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"])

/** Поле ввода: там буквы, пробел и Enter принадлежат тексту. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true
  if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type)
  return false
}

/**
 * Сочетание вида "mod+KeyK": mod это Ctrl, shift и alt по желанию, последней
 * идёт KeyboardEvent.code. Код не зависит от раскладки: Ctrl+K работает и в русской.
 */
export function matchHotkey(event: KeyboardEvent, combo: string): boolean {
  const parts = combo.split("+")
  const code = parts.pop()
  return (
    event.code === code &&
    event.ctrlKey === parts.includes("mod") &&
    event.shiftKey === parts.includes("shift") &&
    event.altKey === parts.includes("alt") &&
    !event.metaKey
  )
}

export type HotkeyMap = Record<string, (event: KeyboardEvent) => boolean | void>

/**
 * Клавиши окна. Сочетания с Ctrl работают и в полях ввода, простые клавиши
 * там отдаются тексту. Обработчики берутся свежие на каждое нажатие.
 * Обработчик, вернувший false, отказывается от клавиши: браузер обработает её сам.
 */
export function useHotkeys(map: HotkeyMap, enabled = true): void {
  const latest = useRef(map)
  useLayoutEffect(() => {
    latest.current = map
  })
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      for (const [combo, action] of Object.entries(latest.current)) {
        if (!matchHotkey(event, combo)) continue
        if (!combo.startsWith("mod+") && isEditableTarget(event.target)) return
        if (action(event) === false) return
        event.preventDefault()
        return
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [enabled])
}
