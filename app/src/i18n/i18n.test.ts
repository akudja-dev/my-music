import { describe, expect, it } from "vitest"
import { countLabel, formatBytes, formatDate, formatRelative, plural, TRACKS } from "@/lib/format"
import { interpolate, t } from "."
import { getLocale, setLocale } from "./locale"

describe("i18n", () => {
  it("по умолчанию говорит по-русски", () => {
    expect(getLocale()).toBe("ru")
    expect(t("Загрузка")).toBe("Загрузка")
  })

  it("переключается на английский", () => {
    setLocale("en")
    expect(getLocale()).toBe("en")
    expect(t("Загрузка")).toBe("Download")
    expect(t("Загрузка", undefined, "status")).toBe("Downloading")
  })

  it("подставляет значения", () => {
    expect(interpolate("Шаг {step} из {total}", { step: 2, total: 3 })).toBe("Шаг 2 из 3")
    expect(interpolate("Шаг {step}", {})).toBe("Шаг {step}")
  })

  it("склоняет слова по правилам языка", () => {
    expect(plural(1, TRACKS)).toBe("трек")
    expect(plural(3, TRACKS)).toBe("трека")
    expect(plural(11, TRACKS)).toBe("треков")
    setLocale("en")
    expect(plural(1, TRACKS)).toBe("track")
    expect(plural(2, TRACKS)).toBe("tracks")
    expect(countLabel(3, TRACKS)).toBe("3 tracks")
  })

  it("форматирует размеры и даты на языке интерфейса", () => {
    expect(formatBytes(1536)).toBe("1,5\u00a0КБ")
    setLocale("en")
    expect(formatBytes(1536)).toBe("1.5\u00a0KB")
    expect(formatRelative(new Date().toISOString())).toBe("just now")
    expect(formatDate(new Date(2026, 9, 10), new Date(2026, 11, 14))).toBe("Oct 10")
  })
})
