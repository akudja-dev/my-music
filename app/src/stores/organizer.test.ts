import { beforeEach, describe, expect, it } from "vitest"
import { useOrganizer } from "./organizer"

const idle = useOrganizer.getState()

beforeEach(() => {
  useOrganizer.setState(idle, true)
})

describe("useOrganizer", () => {
  it("запоздалый прогресс не залипает до следующей задачи", () => {
    useOrganizer.getState().setBusy({ busy: true, task: "A", queued: 0 })
    useOrganizer.getState().setProgress({ task: "A", stage: "identify", current: 1, total: 2, message: "x" })
    useOrganizer.getState().setBusy({ busy: false, task: null, queued: 0 })
    useOrganizer.getState().setProgress({ task: "A", stage: "identify", current: 2, total: 2, message: "y" })
    expect(useOrganizer.getState().progress).toBeNull()
    useOrganizer.getState().setBusy({ busy: true, task: "B", queued: 0 })
    expect(useOrganizer.getState().progress).toBeNull()
  })

  it("та же задача сохраняет прогресс, когда меняется очередь", () => {
    useOrganizer.getState().setBusy({ busy: true, task: "A", queued: 0 })
    useOrganizer.getState().setProgress({ task: "A", stage: "identify", current: 1, total: 2, message: "x" })
    useOrganizer.getState().setBusy({ busy: true, task: "A", queued: 3 })
    expect(useOrganizer.getState()).toMatchObject({ queued: 3, progress: { current: 1 } })
  })
})
