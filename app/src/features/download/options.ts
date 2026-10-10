import { useMemo, useState } from "react"
import { type DownloadOptions, type Preset, usePresets } from "@/api/downloads"
import { useSettings } from "@/api/queries"

export const DEFAULT_OPTIONS: DownloadOptions = {
  format: "original",
  mp3_quality: "320",
  sponsorblock: true,
  split_chapters: false,
}

interface Choice {
  presetId: string | null
  options: DownloadOptions
}

/**
 * Опции загрузки: по умолчанию пресет из настроек (download.preset_id). Правка
 * любого поля превращает выбор в «Свои настройки» (presetId null).
 */
export function useDownloadOptions() {
  const settings = useSettings().data
  const presets = usePresets().data
  const [choice, setChoice] = useState<Choice | null>(null)
  const fallback = useMemo<Choice>(() => {
    const wanted = settings?.download.preset_id ?? "original"
    const preset = presets?.find((item) => item.id === wanted) ?? presets?.[0]
    return preset ? { presetId: preset.id, options: preset.options } : { presetId: "original", options: DEFAULT_OPTIONS }
  }, [settings, presets])
  const current = choice ?? fallback
  return {
    presetId: current.presetId,
    options: current.options,
    presets: presets ?? [],
    choosePreset: (preset: Preset) => setChoice({ presetId: preset.id, options: preset.options }),
    update: (patch: Partial<DownloadOptions>) => setChoice({ presetId: null, options: { ...current.options, ...patch } }),
  }
}

export type DownloadOptionsState = ReturnType<typeof useDownloadOptions>
