import { describe, expect, it } from "vitest"
import {
  DEFAULT_TEMPLATES,
  inboxNameError,
  insertAt,
  isEmail,
  isProxy,
  isRateLimit,
  keyStateView,
  sameTemplates,
  templatesOf,
  toolLabel,
  toolPathPatch,
  toolSource,
} from "./labels"

describe("подписи настроек", () => {
  it("инструменты", () => {
    expect(toolLabel("js_runtime")).toBe("JS-рантайм")
    expect(toolLabel("other")).toBe("other")
    expect(toolSource("tools")).toBe("установлен приложением")
    expect(toolSource(null)).toBeNull()
    expect(toolPathPatch("fpcalc", "C:\\bin\\fpcalc.exe")).toEqual({ tools: { fpcalc_path: "C:\\bin\\fpcalc.exe" } })
    expect(toolPathPatch("ffmpeg", null)).toEqual({ tools: { ffmpeg_path: null } })
  })

  it("проверка текстовых полей", () => {
    expect(isRateLimit("2M")).toBe(true)
    expect(isRateLimit("1.5m")).toBe(true)
    expect(isRateLimit("быстро")).toBe(false)
    expect(isProxy("socks5://127.0.0.1:1080")).toBe(true)
    expect(isProxy("localhost:8080")).toBe(false)
    expect(isEmail("me@example.com")).toBe(true)
    expect(isEmail("me@")).toBe(false)
    expect(inboxNameError("_inbox")).toBeNull()
    expect(inboxNameError("  ")).toBe("Имя папки не может быть пустым")
    expect(inboxNameError("in/box")).toBe('Без символов \\ / : * ? " < > |')
    expect(inboxNameError("inbox.")).toBe("Имя не может кончаться точкой")
  })

  it("состояние ключа", () => {
    expect(keyStateView("invalid")).toMatchObject({ label: "Ключ не принят", tone: "destructive" })
    expect(keyStateView("ok")).toMatchObject({ label: "Ключ работает", tone: "success" })
  })

  it("шаблоны: вставка на место выделения, сравнение", () => {
    expect(insertAt("{artist} - ", "{title}", 11, 11)).toEqual({ text: "{artist} - {title}", caret: 18 })
    expect(insertAt("abc", "X", 1, 2)).toEqual({ text: "aXc", caret: 2 })
    expect(insertAt("abc", "X", 10, 10)).toEqual({ text: "abcX", caret: 4 })
    expect(sameTemplates(DEFAULT_TEMPLATES, templatesOf({ ...DEFAULT_TEMPLATES }))).toBe(true)
    expect(sameTemplates(DEFAULT_TEMPLATES, { ...DEFAULT_TEMPLATES, loose_file: "{title}" })).toBe(false)
  })
})
