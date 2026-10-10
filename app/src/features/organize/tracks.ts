import { fileAudioUrl, fileCoverUrl } from "@/api/client"
import type { PlayerTrack } from "@/features/player/store"

/** Трек для плеера по файлу во входящих или библиотеке; null, пока сервис не готов. */
export function fileTrack(path: string, title: string, artist: string | null, hasArt: boolean): PlayerTrack | null {
  const src = fileAudioUrl(path)
  if (!src) return null
  return { id: `file:${path}`, src, title, subtitle: artist, cover: hasArt ? fileCoverUrl(path) : null }
}
