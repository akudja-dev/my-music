import { describe, expect, it } from "vitest"
import { makeJournal } from "@/test/fixtures"
import { journalCounts, journalSource, operationLabel } from "./journalLabels"

describe("журнал", () => {
  it("источник, операция и счётчики", () => {
    expect(journalSource("decision")).toBe("Решение")
    expect(journalSource("manual")).toBe("Разбор папки")
    expect(journalSource("other")).toBe("Прогон")
    expect(operationLabel("move")).toBe("Перемещён")
    expect(operationLabel("rmdir")).toBe("Удалена пустая папка")
    expect(journalCounts(makeJournal())).toEqual({ moved: 3, tagged: 3, covers: 1 })
    expect(journalCounts(makeJournal({ counts: { files_moved: "x" } }))).toEqual({ moved: 0, tagged: 0, covers: 0 })
  })
})
