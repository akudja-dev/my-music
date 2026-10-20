import { describe, expect, it } from "vitest"
import {
  DEFAULT_TEMPLATES,
  collectionPathError,
  collectionStatusText,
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

  it("путь медиатеки", () => {
    expect(collectionPathError("")).toBeNull()
    expect(collectionPathError("D:\\Music")).toBeNull()
    expect(collectionPathError("\\\\192.168.1.131\\KoelMusic")).toBeNull()
    expect(collectionPathError("//nas/Music")).toBeNull()
    expect(collectionPathError("Music")).toBe("Нужен полный путь: D:\\Music или \\\\сервер\\папка")
    expect(collectionPathError("\\\\nas")).not.toBeNull()
  })

  it("состояние медиатеки", () => {
    const base = { root: "D:\\M", tracks: 21, scanned_at: null, progress: null, total: null, message: null }
    expect(collectionStatusText({ ...base, state: "ready" })).toEqual({ text: "В медиатеке 21 трек", tone: "muted" })
    expect(collectionStatusText({ ...base, state: "scanning", progress: 5, total: 40 }).text).toBe(
      "Читаю медиатеку: 5 из 40",
    )
    expect(collectionStatusText({ ...base, state: "unavailable", message: "Нет сети" })).toEqual({
      text: "Нет сети",
      tone: "warning",
    })
    expect(collectionStatusText({ ...base, state: "off" }).text).toBe("")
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
