import { describe, expect, it } from "vitest"
import { contrast, mix, parseHex, readableOn, systemAccentVars, toHex } from "./accent"

describe("parseHex и toHex", () => {
  it("туда и обратно", () => {
    expect(parseHex("#0078D4")).toEqual({ r: 0, g: 120, b: 212 })
    expect(toHex({ r: 0, g: 120, b: 212 })).toBe("#0078d4")
  })
  it("мусор не разбирается", () => {
    expect(parseHex("blue")).toBeNull()
    expect(parseHex("#fff")).toBeNull()
  })
})

describe("контраст", () => {
  it("белый на чёрном 21:1", () => {
    expect(contrast({ r: 255, g: 255, b: 255 }, { r: 0, g: 0, b: 0 })).toBeCloseTo(21, 5)
  })
  it("смесь с белым светлеет", () => {
    expect(mix({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }, 0.5)).toEqual({ r: 127.5, g: 127.5, b: 127.5 })
  })
  it("текст выбирается по контрасту", () => {
    expect(readableOn({ r: 0, g: 70, b: 140 })).toBe("#ffffff")
    expect(readableOn({ r: 255, g: 215, b: 0 })).toBe("#000000")
  })
})

describe("systemAccentVars", () => {
  it("синий Windows: светлая заливка темнее, тёмная светлее", () => {
    expect(systemAccentVars("#0078d4")).toEqual({
      "--accent-system": "#0066b4",
      "--accent-system-foreground": "#ffffff",
      "--accent-system-dark": "#66aee5",
      "--accent-system-dark-foreground": "#000000",
    })
  })
  it("неверный цвет", () => {
    expect(systemAccentVars("нет")).toBeNull()
  })
})
