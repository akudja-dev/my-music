import { describe, expect, it } from "vitest"
import {
  TRACKS,
  countLabel,
  formatBytes,
  formatDate,
  formatDuration,
  formatPercent,
  formatRelative,
  formatSpeed,
  plural,
} from "./format"

const NBSP = "\u00a0"

describe("formatDuration", () => {
  it("минуты и секунды", () => expect(formatDuration(245)).toBe("4:05"))
  it("часы", () => expect(formatDuration(3725)).toBe("1:02:05"))
  it("округление", () => expect(formatDuration(59.6)).toBe("1:00"))
  it("пустое значение", () => {
    expect(formatDuration(null)).toBe("-:--")
    expect(formatDuration(Number.NaN)).toBe("-:--")
  })
})

describe("formatBytes и formatSpeed", () => {
  it("байты", () => expect(formatBytes(512)).toBe(`512${NBSP}Б`))
  it("килобайты с дробью", () => expect(formatBytes(1536)).toBe(`1,5${NBSP}КБ`))
  it("мегабайты", () => expect(formatBytes(3.4 * 1024 * 1024)).toBe(`3,4${NBSP}МБ`))
  it("крупные без дроби", () => expect(formatBytes(150 * 1024 * 1024)).toBe(`150${NBSP}МБ`))
  it("пусто", () => expect(formatBytes(undefined)).toBe("-"))
  it("скорость", () => {
    expect(formatSpeed(1.5 * 1024 * 1024)).toBe(`1,5${NBSP}МБ/с`)
    expect(formatSpeed(null)).toBe("")
  })
  it("проценты", () => {
    expect(formatPercent(0.426)).toBe("43%")
    expect(formatPercent(3)).toBe("100%")
  })
})

describe("plural", () => {
  it.each([
    [0, "треков"],
    [1, "трек"],
    [2, "трека"],
    [5, "треков"],
    [11, "треков"],
    [14, "треков"],
    [21, "трек"],
    [22, "трека"],
    [112, "треков"],
  ])("%i", (count, word) => expect(plural(count, TRACKS)).toBe(word))
  it("с числом", () => expect(countLabel(3, TRACKS)).toBe("3 трека"))
})

describe("formatRelative", () => {
  const now = new Date(2026, 9, 10, 15, 0, 0)
  const at = (year: number, month: number, day: number, hour: number, minute: number) =>
    new Date(year, month, day, hour, minute).toISOString()
  const time = (date: Date) => new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" }).format(date)

  it("только что", () => expect(formatRelative(new Date(2026, 9, 10, 14, 59, 40).toISOString(), now)).toBe("только что"))
  it("минуты", () => expect(formatRelative(at(2026, 9, 10, 14, 45), now)).toBe("15 мин назад"))
  it("часы сегодня", () => expect(formatRelative(at(2026, 9, 10, 12, 0), now)).toBe("3 ч назад"))
  it("сегодня утром", () =>
    expect(formatRelative(at(2026, 9, 10, 8, 30), now)).toBe(`сегодня, ${time(new Date(2026, 9, 10, 8, 30))}`))
  it("вчера", () =>
    expect(formatRelative(at(2026, 9, 9, 20, 15), now)).toBe(`вчера, ${time(new Date(2026, 9, 9, 20, 15))}`))
  it("давно", () => {
    const date = new Date(2026, 8, 1, 10, 0)
    expect(formatRelative(date.toISOString(), now)).toBe(formatDate(date, now))
  })
  it("прошлый год с годом", () => {
    expect(formatDate(new Date(2025, 8, 1, 10, 0), now)).toContain("2025")
  })
  it("мусор", () => {
    expect(formatRelative("nope", now)).toBe("")
    expect(formatRelative(null, now)).toBe("")
  })
})
