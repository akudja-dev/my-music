import { describe, expect, it } from "vitest"
import { displayUrl, extractUrls, parseInput, sourceOf } from "./url"

describe("extractUrls", () => {
  it("по строкам", () => {
    expect(extractUrls("https://youtu.be/a1\nhttps://soundcloud.com/x/y")).toEqual([
      "https://youtu.be/a1",
      "https://soundcloud.com/x/y",
    ])
  })
  it("внутри текста, без хвостовой пунктуации", () => {
    expect(extractUrls("смотри (https://www.youtube.com/watch?v=abc), круто")).toEqual([
      "https://www.youtube.com/watch?v=abc",
    ])
  })
  it("известные сайты без схемы", () => {
    expect(extractUrls("youtu.be/abc music.youtube.com/playlist?list=OLAK5uy_x")).toEqual([
      "https://youtu.be/abc",
      "https://music.youtube.com/playlist?list=OLAK5uy_x",
    ])
  })
  it("повторы убираются, порядок сохраняется", () => {
    expect(extractUrls("https://youtu.be/b youtu.be/a https://youtu.be/b")).toEqual([
      "https://youtu.be/b",
      "https://youtu.be/a",
    ])
  })
  it("обычный текст и чужие схемы", () => {
    expect(extractUrls("pink floyd animals")).toEqual([])
    expect(extractUrls("ftp://example.com/x")).toEqual([])
  })
})

describe("parseInput", () => {
  it("пусто", () => expect(parseInput("   ")).toEqual({ kind: "empty" }))
  it("ссылки", () => expect(parseInput(" https://youtu.be/a ")).toEqual({ kind: "urls", urls: ["https://youtu.be/a"] }))
  it("поиск со сжатыми пробелами", () =>
    expect(parseInput("  pink   floyd ")).toEqual({ kind: "search", query: "pink floyd" }))
})

describe("sourceOf", () => {
  it.each([
    ["https://music.youtube.com/watch?v=1", "ytmusic"],
    ["https://www.youtube.com/watch?v=1", "youtube"],
    ["https://youtu.be/1", "youtube"],
    ["https://m.soundcloud.com/a/b", "soundcloud"],
    ["https://artist.bandcamp.com/album/x", "bandcamp"],
    ["https://vk.com/audio", "vk"],
    ["https://music.yandex.ru/album/1", "yandex"],
    ["https://notyoutube.com/x", "other"],
    ["мусор", "other"],
  ])("%s", (url, source) => expect(sourceOf(url)).toBe(source))
})

describe("displayUrl", () => {
  it("без схемы и www", () => {
    expect(displayUrl("https://www.youtube.com/watch?v=abc")).toBe("youtube.com/watch?v=abc")
    expect(displayUrl("не ссылка")).toBe("не ссылка")
  })
})
