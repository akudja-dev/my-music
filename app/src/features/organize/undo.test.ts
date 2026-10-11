import { toast } from "sonner"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { toastWithUndo } from "./undo"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function undoAction(): { label: string; onClick: () => void } | undefined {
  const options = vi.mocked(toast.success).mock.calls[0]?.[1]
  return options?.action as unknown as { label: string; onClick: () => void } | undefined
}

describe("toastWithUndo", () => {
  it("«Отменить» откатывает прогон и сообщает итог", async () => {
    const api = mockApi({
      "POST /api/organize/journals/run-1.jsonl/undo": () => ({ moves: 1, tags: 0, covers: 0, dirs: 0, errors: 0 }),
    })
    toastWithUndo("Готово", "run-1.jsonl")
    expect(undoAction()?.label).toBe("Отменить")
    undoAction()?.onClick()
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("Отменено: файлы вернулись на прежние места"))
    expect(api.calls[0].body).toEqual({ dry_run: false })
  })

  it("без журнала отменять нечего", () => {
    toastWithUndo("Готово", null)
    expect(undoAction()).toBeUndefined()
  })
})
