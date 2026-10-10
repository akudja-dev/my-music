import { describe, expect, it } from "vitest"
import { makeJournal } from "@/test/fixtures"
import { journalCounts, journalSource, operationLabel, undoSummary } from "./journalLabels"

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

  it("итог сухого прогона отката", () => {
    expect(undoSummary({ moves: 3, tags: 3, covers: 1, dirs: 1, errors: 0 })).toBe(
      "Вернётся файлов: 3, теги: 3, обложки: 1, папки: 1.",
    )
    expect(undoSummary({ moves: 1, tags: 0, covers: 0, dirs: 0, errors: 2 })).toBe(
      "Вернётся файлов: 1, теги: 0, обложки: 0, папки: 0. Не получится: 2.",
    )
  })
})
