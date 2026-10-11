import { describe, expect, it } from "vitest"
import { makeGroup, makePlan, makeTrackPlan } from "@/test/fixtures"
import {
  fileName,
  formatTagValue,
  groupMatches,
  groupStatus,
  joinPath,
  preselected,
  prettyPath,
  relativeTo,
  runStages,
  selectable,
  selectionTotals,
  stageLabel,
  tagFieldLabel,
} from "./runLabels"

describe("группы разбора", () => {
  it("статус, отметка по умолчанию и что вообще можно применить", () => {
    expect(groupStatus("auto")).toMatchObject({ label: "Надёжно", tone: "success" })
    expect(groupStatus("ask").label).toBe("Спорно")
    expect(groupStatus("strange").label).toBe("strange")
    const auto = makeGroup({ status: "auto", applicable: true })
    expect(selectable(auto) && preselected(auto)).toBe(true)
    expect(preselected(makeGroup({ status: "unsorted", applicable: true }))).toBe(false)
    expect(selectable(makeGroup({ status: "auto", applicable: true, applied: true }))).toBe(false)
    expect(selectable(makeGroup({ status: "ask", applicable: false }))).toBe(false)
  })

  it("итог выбранного: группы, файлы, переезды, теги, обложки", () => {
    const tracks = [makeTrackPlan(), makeTrackPlan({ source: "b", moves: false, new_art: false })]
    const a = makeGroup({ group_id: "a", applicable: true, plan: makePlan({ tracks, files_moved: 1, tags_changed: 2 }) })
    const b = makeGroup({ group_id: "b", applicable: true, plan: makePlan() })
    expect(selectionTotals([a, b], (group) => group.group_id === "a")).toEqual({
      groups: 1,
      files: 2,
      moved: 1,
      tagged: 2,
      covers: 1,
    })
  })

  it("фильтр по статусу и поиск по названию или папке", () => {
    const group = makeGroup({ status: "auto", title: "Pink Floyd - Animals", source_dir: "C:\\Old\\PF" })
    expect(groupMatches(group, null, "")).toBe(true)
    expect(groupMatches(group, "ask", "")).toBe(false)
    expect(groupMatches(group, "auto", "animals")).toBe(true)
    expect(groupMatches(group, null, "old\\pf")).toBe(true)
    expect(groupMatches(group, null, "zzz")).toBe(false)
  })
})

describe("стадии и пути", () => {
  it("стадии по режиму и их подписи", () => {
    expect(runStages("normal")).toEqual(["scan", "identify"])
    expect(runStages("fingerprint_only")).toEqual(["scan", "fingerprint", "identify"])
    expect(stageLabel("scan")).toBe("Чтение файлов")
    expect(stageLabel(null)).toBe("Подготовка")
  })

  it("пути относительно корня, склейка, красивый вид, имя файла", () => {
    expect(relativeTo("C:\\Old\\Pink Floyd", "C:\\Old")).toBe("Pink Floyd")
    expect(relativeTo("c:\\old", "C:\\Old\\")).toBe("корень папки")
    expect(relativeTo("D:\\Other", "C:\\Old")).toBe("D:\\Other")
    expect(joinPath("C:\\Music\\", "_inbox")).toBe("C:\\Music\\_inbox")
    expect(prettyPath("Pink Floyd\\Animals (1977)")).toBe("Pink Floyd / Animals (1977)")
    expect(fileName("C:\\Old\\a b.mp3")).toBe("a b.mp3")
  })

  it("теги для показа «старое -> новое»", () => {
    expect(tagFieldLabel("albumartist")).toBe("Исполнитель альбома")
    expect(tagFieldLabel("mb_releaseid")).toBe("ID релиза MusicBrainz")
    expect(tagFieldLabel("originaldate")).toBe("Дата оригинала")
    expect(tagFieldLabel("custom")).toBe("custom")
    expect(formatTagValue(null)).toBe("пусто")
    expect(formatTagValue("")).toBe("пусто")
    expect(formatTagValue(1977)).toBe("1977")
  })
})
