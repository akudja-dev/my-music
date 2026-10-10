import { describe, expect, it } from "vitest"
import { makeItem, makeJob } from "@/test/fixtures"
import { patchJobItem, removeJob, summarizeItems, upsertJob } from "./cache"

describe("summarizeItems", () => {
  it("считает как Job.progress и Job.counts на бэкенде", () => {
    const items = [
      makeItem({ id: "a", state: "done", progress: 1 }),
      makeItem({ id: "b", state: "downloading", progress: 0.5 }),
      makeItem({ id: "c", state: "queued" }),
      makeItem({ id: "d", state: "failed", progress: 0.2 }),
    ]
    expect(summarizeItems(items)).toEqual({
      progress: 0.425,
      counts: { total: 4, done: 1, failed: 1, active: 1, queued: 1 },
    })
  })

  it("пустое задание", () => {
    expect(summarizeItems([])).toEqual({ progress: 0, counts: { total: 0, done: 0, failed: 0, active: 0, queued: 0 } })
  })
})

describe("upsertJob", () => {
  it("без загруженного списка ничего не делает", () => {
    expect(upsertJob(undefined, makeJob())).toBeUndefined()
  })

  it("новое задание встаёт первым", () => {
    const list = [makeJob({ id: "old" })]
    expect(upsertJob(list, makeJob({ id: "new" }))?.map((job) => job.id)).toEqual(["new", "old"])
  })

  it("известное заменяется на месте, исходный список не меняется", () => {
    const list = [makeJob({ id: "a" }), makeJob({ id: "b", title: "B" })]
    const next = upsertJob(list, makeJob({ id: "b", title: "B2" }))
    expect(next?.map((job) => job.title)).toEqual(["Song", "B2"])
    expect(list[1].title).toBe("B")
  })

  it("список активных теряет завершённое и не берёт чужое завершённое", () => {
    const list = [makeJob({ id: "a", state: "running" })]
    expect(upsertJob(list, makeJob({ id: "a", state: "done" }), true)).toEqual([])
    expect(upsertJob(list, makeJob({ id: "z", state: "done" }), true)).toBe(list)
  })
})

describe("patchJobItem", () => {
  it("обновляет трек и пересчитывает прогресс задания", () => {
    const list = [makeJob({ items: [makeItem({ id: "i1", state: "downloading" }), makeItem({ id: "i2" })] })]
    const next = patchJobItem(list, { id: "i1", job_id: "j1", progress: 0.5, speed: 1000 })
    expect(next?.[0].items[0].speed).toBe(1000)
    expect(next?.[0].progress).toBe(0.25)
    expect(next?.[0].counts.active).toBe(1)
  })

  it("неизвестное задание или трек оставляют список как есть", () => {
    const list = [makeJob()]
    expect(patchJobItem(list, { id: "nope", job_id: "j1", progress: 1 })).toBe(list)
    expect(patchJobItem(list, { id: "i1", job_id: "nope", progress: 1 })).toBe(list)
    expect(patchJobItem(undefined, { id: "i1", job_id: "j1" })).toBeUndefined()
  })
})

describe("removeJob", () => {
  it("убирает по id", () => {
    expect(removeJob([makeJob({ id: "a" }), makeJob({ id: "b" })], "a")?.map((job) => job.id)).toEqual(["b"])
    expect(removeJob(undefined, "a")).toBeUndefined()
  })
})
