import { describe, expect, it } from "vitest"
import { makeEntry } from "@/test/fixtures"
import { defaultSelection, filterEntries, selectable, setVisible, toggleEntry, totalDuration } from "./selection"

describe("defaultSelection и selectable", () => {
  it("отмечает доступное и ещё не скачанное", () => {
    const entries = [
      makeEntry({ id: "a" }),
      makeEntry({ id: "b", already_downloaded: true }),
      makeEntry({ id: "c", available: false }),
    ]
    expect([...defaultSelection(entries)]).toEqual(["a"])
    expect(selectable(entries).map((entry) => entry.id)).toEqual(["a", "b"])
  })
})

describe("filterEntries", () => {
  const entries = [
    makeEntry({ id: "a", title: "Intro" }),
    makeEntry({ id: "b", title: "Ёлка", tags: { ...makeEntry().tags, artist: "Группа" } }),
  ]
  it("по названию без учёта регистра", () => {
    expect(filterEntries(entries, "INTRO").map((entry) => entry.id)).toEqual(["a"])
  })
  it("по исполнителю", () => {
    expect(filterEntries(entries, "группа").map((entry) => entry.id)).toEqual(["b"])
  })
  it("пустой фильтр возвращает всё", () => {
    expect(filterEntries(entries, "  ")).toHaveLength(2)
  })
})

describe("setVisible и toggleEntry", () => {
  const entries = [makeEntry({ id: "a" }), makeEntry({ id: "b" }), makeEntry({ id: "c", available: false })]

  it("снимает только видимые и не трогает скрытые фильтром", () => {
    expect([...setVisible(new Set(["a", "b", "x"]), entries.slice(0, 1), false)].sort()).toEqual(["b", "x"])
  })
  it("недоступные не отмечаются", () => {
    expect([...setVisible(new Set(), entries, true)].sort()).toEqual(["a", "b"])
  })
  it("переключает один трек", () => {
    expect([...toggleEntry(new Set(["a"]), "a")]).toEqual([])
    expect([...toggleEntry(new Set<string>(), "a")]).toEqual(["a"])
  })
})

describe("totalDuration", () => {
  it("суммирует известные длительности", () => {
    expect(totalDuration([makeEntry({ duration: 100 }), makeEntry({ id: "b", duration: null })])).toBe(100)
  })
})
