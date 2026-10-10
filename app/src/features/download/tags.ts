import type { ProbeResult, TagGuess, TagPatch } from "@/api/downloads"

export interface EditableTags {
  title: string
  artist: string
  album: string
  year: string
  tracknumber: string
}

export function toEditable(tags: TagGuess): EditableTags {
  return {
    title: tags.title ?? "",
    artist: tags.artist ?? "",
    album: tags.album ?? "",
    year: tags.year ? String(tags.year) : "",
    tracknumber: tags.tracknumber ? String(tags.tracknumber) : "",
  }
}

/** Год 1000-2100 или null. */
export function parseYear(text: string): number | null {
  const value = text.trim()
  if (!/^\d{4}$/.test(value)) return null
  const year = Number(value)
  return year >= 1000 && year <= 2100 ? year : null
}

/** Номер трека 1-999 или null. */
export function parsePositive(text: string): number | null {
  const value = text.trim()
  if (!/^\d{1,3}$/.test(value)) return null
  const number = Number(value)
  return number > 0 ? number : null
}

function changedText(original: string | null, edited: string): string | null {
  const value = edited.trim()
  return value && value !== (original ?? "") ? value : null
}

/**
 * Только изменённые непустые поля: бэкенд накладывает их поверх тегов из
 * источника, поэтому стёртое поле оставляет тег как был.
 */
export function tagPatch(original: TagGuess, edited: EditableTags): TagPatch | null {
  const patch: TagPatch = {}
  const title = changedText(original.title, edited.title)
  const artist = changedText(original.artist, edited.artist)
  const album = changedText(original.album, edited.album)
  const year = parseYear(edited.year)
  const tracknumber = parsePositive(edited.tracknumber)
  if (title) patch.title = title
  if (artist) patch.artist = artist
  if (album) patch.album = album
  if (year !== null && year !== original.year) patch.year = year
  if (tracknumber !== null && tracknumber !== original.tracknumber) patch.tracknumber = tracknumber
  return Object.keys(patch).length ? patch : null
}

export interface AlbumFields {
  album: string
  albumartist: string
  year: string
}

/** Поля альбома для режима «Как альбом»: из метаданных источника или название плейлиста. */
export function albumFields(probe: ProbeResult): AlbumFields {
  return {
    album: probe.album?.album ?? probe.title,
    albumartist: probe.album?.albumartist ?? probe.album?.artist ?? "",
    year: probe.album?.year ? String(probe.album.year) : "",
  }
}

export function albumPatch(original: TagGuess | null, edited: AlbumFields): TagPatch | null {
  const patch: TagPatch = {}
  const album = changedText(original?.album ?? null, edited.album)
  const albumartist = changedText(original?.albumartist ?? original?.artist ?? null, edited.albumartist)
  const year = parseYear(edited.year)
  if (album) patch.album = album
  if (albumartist) patch.albumartist = albumartist
  if (year !== null && year !== (original?.year ?? null)) patch.year = year
  return Object.keys(patch).length ? patch : null
}
