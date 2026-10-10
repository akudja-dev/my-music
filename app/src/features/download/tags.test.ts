import { describe, expect, it } from "vitest"
import type { TagGuess } from "@/api/downloads"
import { makeProbe } from "@/test/fixtures"
import { albumFields, albumPatch, parsePositive, parseYear, tagPatch, toEditable } from "./tags"

const original: TagGuess = {
  title: "Song",
  artist: "Band",
  album: null,
  albumartist: null,
  year: 2001,
  tracknumber: null,
  tracktotal: null,
  discnumber: null,
}

describe("toEditable", () => {
  it("пустые поля становятся пустыми строками", () => {
    expect(toEditable(original)).toEqual({ title: "Song", artist: "Band", album: "", year: "2001", tracknumber: "" })
  })
})

describe("tagPatch", () => {
  it("без изменений ничего не отправляется", () => {
    expect(tagPatch(original, toEditable(original))).toBeNull()
  })
  it("только изменённые поля, с обрезкой пробелов", () => {
    expect(tagPatch(original, { ...toEditable(original), title: "  Song (Live) ", album: "Album" })).toEqual({
      title: "Song (Live)",
      album: "Album",
    })
  })
  it("стёртое поле не затирает тег источника", () => {
    expect(tagPatch(original, { ...toEditable(original), artist: "   " })).toBeNull()
  })
  it("год и номер трека числами, мусор игнорируется", () => {
    expect(tagPatch(original, { ...toEditable(original), year: "1999", tracknumber: "3" })).toEqual({
      year: 1999,
      tracknumber: 3,
    })
    expect(tagPatch(original, { ...toEditable(original), year: "99", tracknumber: "abc" })).toBeNull()
  })
})

describe("parseYear и parsePositive", () => {
  it.each([
    ["2001", 2001],
    [" 1987 ", 1987],
    ["99", null],
    ["3000", null],
    ["", null],
  ])("год %s", (text, year) => expect(parseYear(text)).toBe(year))
  it.each([
    ["7", 7],
    ["0", null],
    ["1000", null],
    ["2a", null],
  ])("номер %s", (text, number) => expect(parsePositive(text)).toBe(number))
})

describe("albumFields и albumPatch", () => {
  const probe = makeProbe({
    kind: "playlist",
    is_album: true,
    album: { ...original, title: null, album: "LP", albumartist: "Band", year: 1999 },
  })
  it("поля альбома из пробы", () => {
    expect(albumFields(probe)).toEqual({ album: "LP", albumartist: "Band", year: "1999" })
  })
  it("в задание уходят только изменения", () => {
    expect(albumPatch(probe.album, albumFields(probe))).toBeNull()
    expect(albumPatch(probe.album, { album: "LP (Deluxe)", albumartist: "Band", year: "1999" })).toEqual({
      album: "LP (Deluxe)",
    })
  })
  it("альбом без данных из источника берёт название плейлиста", () => {
    expect(albumFields(makeProbe({ kind: "playlist", title: "Mix", album: null }))).toEqual({
      album: "Mix",
      albumartist: "",
      year: "",
    })
  })
})
