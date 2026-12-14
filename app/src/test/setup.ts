import "@testing-library/jest-dom/vitest"
import { cleanup, configure } from "@testing-library/react"
import { afterEach, beforeEach, vi } from "vitest"
import { setLocale } from "@/i18n/locale"

// findBy и waitFor по умолчанию ждут одну секунду: на загруженном раннере CI
// debounce и перерисовка не укладываются, хотя тест исправен.
configure({ asyncUtilTimeout: 5000 })

// jsdom не умеет ResizeObserver и scrollIntoView, а Radix и cmdk их вызывают.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver
Element.prototype.scrollIntoView ??= function scrollIntoView() {}
// Меню и списки Radix спрашивают захват указателя, которого в jsdom нет.
Element.prototype.hasPointerCapture ??= function hasPointerCapture() {
  return false
}
Element.prototype.setPointerCapture ??= function setPointerCapture() {}
Element.prototype.releasePointerCapture ??= function releasePointerCapture() {}

// jsdom не воспроизводит медиа: play и pause заглушки, currentTime просто хранится.
Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: vi.fn(() => Promise.resolve()) })
Object.defineProperty(HTMLMediaElement.prototype, "pause", { configurable: true, value: vi.fn() })
Object.defineProperty(HTMLMediaElement.prototype, "load", { configurable: true, value: vi.fn() })
const mediaTimes = new WeakMap<HTMLMediaElement, number>()
Object.defineProperty(HTMLMediaElement.prototype, "currentTime", {
  configurable: true,
  get(this: HTMLMediaElement) {
    return mediaTimes.get(this) ?? 0
  },
  set(this: HTMLMediaElement, value: number) {
    mediaTimes.set(this, value)
  },
})

beforeEach(() => {
  // Экран выбора языка при запуске в тестах не нужен: они ждут обычную оболочку.
  setLocale("ru")
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  // Свои проверки выбора языка зовут resetLocale и управляют им сами.
  setLocale("ru")
  document.documentElement.className = ""
  document.documentElement.removeAttribute("style")
  document.documentElement.removeAttribute("data-accent")
  document.documentElement.removeAttribute("data-blur")
})
