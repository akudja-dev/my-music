import { describe, expect, it } from "vitest"
import { makeCandidate } from "@/test/fixtures"
import { candidateLine, candidateMeta, predictionStatus } from "./prediction"

describe("predictionStatus", () => {
  it.each([
    ["auto", "Надёжное совпадение", "success"],
    ["ask", "Спорное совпадение", "warning"],
    ["unsorted", "Не опознано", "muted"],
    ["что-то новое", "Не опознано", "muted"],
  ])("%s", (status, label, tone) => {
    expect(predictionStatus(status)).toMatchObject({ label, tone })
  })
})

describe("candidateLine", () => {
  it("исполнитель, альбом, год и страна", () => {
    expect(candidateLine(makeCandidate())).toBe("Band · Album · 2001 · GB")
  })
  it("год оригинала, если отличается", () => {
    expect(candidateLine(makeCandidate({ year: 2011, original_year: 1977, country: null }))).toBe(
      "Band · Album · 2011 (оригинал 1977)",
    )
  })
})

describe("candidateMeta", () => {
  it("строка под названием релиза: без повтора названия", () => {
    expect(candidateMeta(makeCandidate())).toBe("Band · 2001 · GB")
    expect(candidateMeta(makeCandidate({ year: 2011, original_year: 1977, country: null }))).toBe(
      "Band · 2011 (оригинал 1977)",
    )
  })
})
