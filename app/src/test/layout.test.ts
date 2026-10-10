import { describe, expect, it } from "vitest"

const sources = import.meta.glob(
  ["../app/*.tsx", "../components/common/*.tsx", "../components/shell/*.tsx", "../features/**/*.tsx", "!**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>

/** Строки классов, где есть `grid`, но нет базового `grid-cols-*`. */
function implicitGrids(source: string): string[] {
  return (source.match(/"[^"\n]*"/g) ?? []).filter((literal) => {
    const tokens = literal.slice(1, -1).split(/\s+/)
    return tokens.includes("grid") && !tokens.some((token) => token.startsWith("grid-cols-"))
  })
}

describe("вёрстка", () => {
  it("у сеток явные колонки: неявная auto-колонка раздувается длинным названием с truncate", () => {
    const offenders = Object.entries(sources).flatMap(([file, source]) =>
      implicitGrids(source).map((literal) => `${file}: ${literal}`),
    )
    expect(Object.keys(sources).length).toBeGreaterThan(40)
    expect(offenders).toEqual([])
  })
})
