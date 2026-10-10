import { describe, expect, it } from "vitest"
import { makeItem, makeJob } from "@/test/fixtures"
import { itemStatus, jobActions, jobMilestone, jobStatus, milestoneKey, revealTarget, transferStats } from "./status"

const playlist = (overrides: Parameters<typeof makeJob>[0] = {}) => {
  const items = overrides.items ?? [
    makeItem({ id: "a", state: "done", progress: 1 }),
    makeItem({ id: "b", state: "downloading", progress: 0.5, speed: 1000, eta: 30 }),
    makeItem({ id: "c", state: "downloading", progress: 0.2, speed: 500, eta: 90 }),
  ]
  const done = items.filter((item) => item.state === "done").length
  return makeJob({
    kind: "playlist",
    mode: "album",
    items,
    counts: { total: items.length, done, failed: 0, active: 0, queued: 0 },
    ...overrides,
  })
}

describe("jobStatus", () => {
  it("очередь, пауза, отмена, ошибка", () => {
    expect(jobStatus(makeJob({ state: "queued" })).label).toBe("В очереди")
    expect(jobStatus(makeJob({ state: "paused" })).label).toBe("Пауза")
    expect(jobStatus(makeJob({ state: "canceled" })).label).toBe("Отменено")
    expect(jobStatus(makeJob({ state: "failed" }))).toMatchObject({ label: "Ошибка", tone: "destructive" })
  })

  it("загрузка плейлиста со счётчиком, обработка", () => {
    expect(jobStatus(playlist({ state: "running" })).label).toBe("Загрузка: 1 из 3")
    const processing = makeJob({ state: "running", items: [makeItem({ state: "processing" })] })
    expect(jobStatus(processing)).toMatchObject({ label: "Обработка", spin: true })
  })

  it("после загрузки показывает организацию и её итог", () => {
    expect(jobStatus(makeJob({ state: "done", organize_state: "running" })).label).toBe("Организация")
    expect(jobStatus(makeJob({ state: "done", organize_state: "needs_decision" }))).toMatchObject({
      label: "Требует решения",
      tone: "warning",
    })
    expect(jobStatus(makeJob({ state: "done", organize_state: "in_inbox" })).label).toBe("Во входящих")
    expect(jobStatus(makeJob({ state: "done", organize_state: "failed" })).label).toBe("Ошибка организации")
    expect(jobStatus(makeJob({ state: "done", organize_state: "done" }))).toMatchObject({ label: "Готово", tone: "success" })
  })

  it("без автоорганизации готовое лежит во входящих", () => {
    expect(jobStatus(makeJob({ state: "done", organize_state: null })).label).toBe("Во входящих")
  })

  it("частичный итог со счётчиком", () => {
    const job = playlist({
      state: "partial",
      organize_state: "done",
      items: [makeItem({ id: "a", state: "done" }), makeItem({ id: "b", state: "failed" })],
    })
    expect(jobStatus(job)).toMatchObject({ label: "Готово частично: 1 из 2", tone: "warning" })
  })

  it("частичный итог не прячется за «Входящими»", () => {
    const items = [makeItem({ id: "a", state: "done" }), makeItem({ id: "b", state: "failed" })]
    for (const organize_state of ["in_inbox", null] as const) {
      expect(jobStatus(playlist({ state: "partial", organize_state, items }))).toMatchObject({
        label: "Готово частично: 1 из 2",
        tone: "warning",
      })
    }
    expect(jobStatus(playlist({ state: "partial", organize_state: "needs_decision", items })).label).toBe(
      "Требует решения",
    )
  })
})

describe("itemStatus", () => {
  it("трек в библиотеке, с заметкой организации, в работе", () => {
    expect(itemStatus(makeItem({ state: "done", final_path: "C:\\Music\\a.opus" })).label).toBe("В библиотеке")
    expect(itemStatus(makeItem({ state: "done", organize_note: "требует решения" })).label).toBe("Требует решения")
    expect(itemStatus(makeItem({ state: "processing", stage: "Обложка" })).label).toBe("Обложка")
    expect(itemStatus(makeItem({ state: "failed" })).tone).toBe("destructive")
  })
})

describe("jobActions и revealTarget", () => {
  it("идущее задание можно поставить на паузу или отменить, но не убрать", () => {
    expect(jobActions(makeJob({ state: "running" }))).toEqual(["pause", "cancel"])
    expect(jobActions(makeJob({ state: "paused" }))).toEqual(["resume", "cancel"])
  })

  it("частичный итог: решение, проводник, повтор, убрать", () => {
    const job = makeJob({
      state: "partial",
      organize_state: "needs_decision",
      items: [makeItem({ id: "a", state: "done", file_path: "C:\\Music\\_inbox\\a.opus" }), makeItem({ id: "b", state: "failed" })],
    })
    expect(jobActions(job)).toEqual(["decide", "reveal", "retry", "remove"])
    expect(revealTarget(job)).toBe("C:\\Music\\_inbox\\a.opus")
  })

  it("итоговый путь важнее пути во входящих", () => {
    const job = makeJob({
      state: "done",
      items: [makeItem({ state: "done", file_path: "C:\\in\\a.opus", final_path: "C:\\lib\\a.opus" })],
    })
    expect(revealTarget(job)).toBe("C:\\lib\\a.opus")
    expect(jobActions(job)).toEqual(["reveal", "remove"])
  })
})

describe("transferStats", () => {
  it("скорость суммируется, оставшееся время по самому долгому", () => {
    expect(transferStats(playlist({ state: "running" }))).toEqual({ speed: 1500, eta: 90 })
    expect(transferStats(makeJob({ state: "queued" }))).toEqual({ speed: null, eta: null })
  })
})

describe("jobMilestone", () => {
  const running = milestoneKey(makeJob({ state: "running" }))

  it("первое увиденное состояние уведомления не даёт", () => {
    expect(jobMilestone(undefined, makeJob({ state: "done", organize_state: "done" }))).toBeNull()
  })

  it("ждёт конца организации и уведомляет один раз", () => {
    const pending = makeJob({ state: "done", organize_state: "pending" })
    expect(jobMilestone(running, pending)).toBeNull()
    const done = makeJob({ state: "done", organize_state: "done" })
    expect(jobMilestone(milestoneKey(pending), done)).toEqual({ title: "Загрузка готова", body: "«Song» в библиотеке" })
    expect(jobMilestone(milestoneKey(done), done)).toBeNull()
  })

  it("решение уведомляет бэкенд, здесь молчим", () => {
    expect(jobMilestone(running, makeJob({ state: "done", organize_state: "needs_decision" }))).toBeNull()
  })

  it("входящие, частичный итог и ошибка", () => {
    expect(jobMilestone(running, makeJob({ state: "done", organize_state: null }))?.body).toBe("«Song» во «Входящих»")
    expect(jobMilestone(running, makeJob({ state: "partial", organize_state: "done" }))?.body).toBe(
      "«Song»: скачано не всё",
    )
    expect(jobMilestone(running, makeJob({ state: "partial", organize_state: "in_inbox" }))?.body).toBe(
      "«Song»: скачано не всё",
    )
    expect(jobMilestone(running, makeJob({ state: "failed" }))).toEqual({ title: "Загрузка не удалась", body: "Song" })
  })
})
