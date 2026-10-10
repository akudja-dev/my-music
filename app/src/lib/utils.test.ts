import { describe, expect, it } from "vitest"
import { cn } from "./utils"

const uiSources = import.meta.glob("../components/ui/*.tsx", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>

describe("cn", () => {
  it("свои размеры текста не принимаются за цвет", () => {
    expect(cn("text-caption font-semibold text-primary")).toBe("text-caption font-semibold text-primary")
    expect(cn("text-small", "text-muted-foreground")).toBe("text-small text-muted-foreground")
  })

  it("размеры текста по-прежнему вытесняют друг друга", () => {
    expect(cn("text-caption", "text-body")).toBe("text-body")
    expect(cn("text-sm", "text-small")).toBe("text-small")
  })

  it("компоненты shadcn берут настроенный cn, а не пакетный", () => {
    const direct = Object.entries(uiSources)
      .filter(([, source]) => source.includes('from "cn"'))
      .map(([file]) => file)
    expect(direct).toEqual([])
  })
})
