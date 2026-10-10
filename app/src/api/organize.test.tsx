import { QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { mockApi } from "@/test/api"
import { makeDecision, makeGroup } from "@/test/fixtures"
import { createTestClient } from "@/test/render"
import { useAssignRelease, useResolveDecision } from "./organize"
import { keys } from "./queries"
import type { DecisionSummary } from "./types"

function wrap(client = createTestClient()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return { client, wrapper }
}

describe("api/organize", () => {
  it("решённая группа сразу уходит из списка", async () => {
    const api = mockApi({
      "POST /api/organize/decisions/g1/resolve": () => ({ group: makeGroup({ status: "chosen" }), journal: "run-1.jsonl" }),
    })
    const { client, wrapper } = wrap()
    client.setQueryData(keys.decisions, [makeDecision(), makeDecision({ group_id: "g2" })])
    const { result } = renderHook(() => useResolveDecision(), { wrapper })
    const outcome = await act(() =>
      result.current.mutateAsync({ groupId: "g1", choice: { kind: "release", value: "r1" } }),
    )
    expect(outcome.journal).toBe("run-1.jsonl")
    expect(api.calls[0].body).toEqual({ kind: "release", value: "r1" })
    expect(client.getQueryData<DecisionSummary[]>(keys.decisions)?.map((item) => item.group_id)).toEqual(["g2"])
  })

  it("действие во входящих перечитывает список", async () => {
    const api = mockApi({ "POST /api/organize/inbox/assign": () => ({ journal: null, moved: 1, errors: [] }) })
    const { client, wrapper } = wrap()
    const invalidate = vi.spyOn(client, "invalidateQueries")
    const { result } = renderHook(() => useAssignRelease(), { wrapper })
    await act(() => result.current.mutateAsync({ paths: ["C:\\in\\a.opus"], release: "id" }))
    expect(api.calls[0].body).toEqual({ paths: ["C:\\in\\a.opus"], release: "id" })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: keys.inbox })
  })
})
