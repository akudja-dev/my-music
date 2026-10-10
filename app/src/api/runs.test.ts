import { describe, expect, it } from "vitest"
import { makeGroup, makeRun } from "@/test/fixtures"
import { markApplied, mergeRun, patchProgress, upsertGroup } from "./runs"

describe("кэш разбора", () => {
  it("событие run сохраняет группы; группа встаёт на своё место или в конец", () => {
    const run = makeRun({ groups: [makeGroup({ group_id: "a" })] })
    expect(mergeRun(run, makeRun({ state: "ready", groups: [] }))).toMatchObject({ state: "ready" })
    expect(mergeRun(run, makeRun({ groups: [] }))?.groups.map((group) => group.group_id)).toEqual(["a"])
    expect(mergeRun(undefined, makeRun())).toBeUndefined()
    const changed = upsertGroup(run, makeGroup({ group_id: "a", status: "chosen" }))
    expect(changed?.groups.map((group) => [group.group_id, group.status])).toEqual([["a", "chosen"]])
    expect(upsertGroup(run, makeGroup({ group_id: "b" }))?.groups.map((group) => group.group_id)).toEqual(["a", "b"])
    expect(upsertGroup(undefined, makeGroup())).toBeUndefined()
  })

  it("прогресс и применённые группы", () => {
    const run = makeRun({ groups: [makeGroup({ group_id: "a" }), makeGroup({ group_id: "b" })] })
    const progress = { run_id: run.id, stage: "identify", current: 3, total: 9, message: "" }
    expect(patchProgress(run, progress)).toMatchObject({ stage: "identify", current: 3, total: 9 })
    expect(markApplied(run, ["b"])?.groups.map((group) => group.applied)).toEqual([false, true])
  })
})
