import { ChevronDown } from "lucide-react"
import { type FormEvent, useId, useState } from "react"
import { toast } from "sonner"
import { type DownloadOptions, type FormatInfo, type Preset, useCreatePreset } from "@/api/downloads"
import { FormField } from "@/components/common/FormField"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { getLocale } from "@/i18n/locale"
import { useT } from "@/i18n/useT"
import { errorMessage } from "@/lib/errors"
import { formatBytes } from "@/lib/format"
import type { DownloadOptionsState } from "./options"
import { codecOf } from "./outcome"

const FORMATS: readonly { value: DownloadOptions["format"]; label: string }[] = [
  { value: "original", label: "Оригинал" },
  { value: "mp3", label: "MP3" },
  { value: "m4a", label: "M4A" },
  { value: "opus", label: "Opus" },
  { value: "flac", label: "FLAC" },
]

const CUSTOM = "custom"
const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
const kilohertz = () =>
  new Intl.NumberFormat(getLocale() === "en" ? "en-US" : "ru-RU", { maximumFractionDigits: 1 })

interface OptionsCardProps {
  state: DownloadOptionsState
  formats: readonly FormatInfo[]
}

/** Формат и обработка загрузки: пресет, формат, качество MP3, SponsorBlock, потоки источника. */
export function OptionsCard({ state, formats }: OptionsCardProps) {
  const [saving, setSaving] = useState(false)
  const t = useT()
  const sponsorId = useId()
  const { options } = state

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Опции")}</CardTitle>
        <CardDescription>{t("Формат и обработка этой загрузки")}</CardDescription>
        <CardAction>
          <Button variant="link" size="sm" onClick={() => setSaving(true)}>
            {t("Сохранить как пресет")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="divide-y divide-border">
        <SettingRow title={t("Пресет")}>
          <Select
            value={state.presetId ?? CUSTOM}
            onValueChange={(id) => {
              const preset = state.presets.find((item) => item.id === id)
              if (preset) state.choosePreset(preset)
            }}
          >
            <SelectTrigger aria-label={t("Пресет")} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {state.presets.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {preset.name}
                </SelectItem>
              ))}
              {state.presetId === null && (
                <SelectItem value={CUSTOM} disabled>
                  {t("Свои настройки")}
                </SelectItem>
              )}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow title={t("Формат")} className="flex-wrap">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label={t("Формат")}
            value={options.format}
            onValueChange={(value) => value && state.update({ format: value as DownloadOptions["format"] })}
          >
            {FORMATS.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value} className={SELECTED}>
                {t(label)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
        {options.format === "mp3" && (
          <SettingRow title={t("Качество MP3")} description={t("320 CBR для любых плееров, V0 меньше по размеру")}>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              spacing={0}
              aria-label={t("Качество MP3")}
              value={options.mp3_quality}
              onValueChange={(value) => value && state.update({ mp3_quality: value as DownloadOptions["mp3_quality"] })}
            >
              <ToggleGroupItem value="320" className={SELECTED}>
                320 CBR
              </ToggleGroupItem>
              <ToggleGroupItem value="v0" className={SELECTED}>
                V0
              </ToggleGroupItem>
            </ToggleGroup>
          </SettingRow>
        )}
        <SettingRow title="SponsorBlock" description={t("Вырезать немузыкальные вставки")} htmlFor={sponsorId}>
          <Switch
            id={sponsorId}
            checked={options.sponsorblock}
            onCheckedChange={(checked) => state.update({ sponsorblock: checked })}
          />
        </SettingRow>
        {formats.length > 0 && <FormatsList formats={formats} />}
      </CardContent>
      <SavePresetDialog open={saving} onOpenChange={setSaving} options={options} onSaved={state.choosePreset} />
    </Card>
  )
}

function FormatsList({ formats }: { formats: readonly FormatInfo[] }) {
  const t = useT()
  return (
    <Collapsible className="group/formats pt-3">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground">
          <ChevronDown className="transition-transform duration-180 group-data-[state=open]/formats:rotate-180" />
          {t("Аудиопотоки ({count})", { count: formats.length })}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <table className="mt-2 w-full text-small">
          <thead className="text-left text-caption text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">{t("Кодек")}</th>
              <th className="py-1 font-medium">{t("Битрейт")}</th>
              <th className="py-1 font-medium">{t("Частота")}</th>
              <th className="py-1 text-right font-medium">{t("Размер")}</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {formats.map((format) => (
              <tr key={format.format_id} className="border-t border-border">
                <td className="py-1.5">{codecOf(format).label}</td>
                <td className="py-1.5">{format.abr ? `${Math.round(format.abr)} kbps` : "-"}</td>
                <td className="py-1.5">
                  {format.asr ? `${kilohertz().format(format.asr / 1000)}${getLocale() === "en" ? " kHz" : " кГц"}` : "-"}
                </td>
                <td className="py-1.5 text-right">{formatBytes(format.filesize)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CollapsibleContent>
    </Collapsible>
  )
}

interface SavePresetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  options: DownloadOptions
  onSaved: (preset: Preset) => void
}

function SavePresetDialog({ open, onOpenChange, options, onSaved }: SavePresetDialogProps) {
  const [name, setName] = useState("")
  const t = useT()
  const create = useCreatePreset()

  const save = (event: FormEvent) => {
    event.preventDefault()
    create.mutate(
      { name: name.trim(), options },
      {
        onSuccess: (preset) => {
          onSaved(preset)
          toast.success(t("Пресет «{name}» сохранён", { name: preset.name }))
          setName("")
          onOpenChange(false)
        },
        onError: (error) => toast.error(errorMessage(error, t("Не удалось сохранить пресет"))),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={save} className="grid grid-cols-1 gap-4">
          <DialogHeader>
            <DialogTitle>{t("Новый пресет")}</DialogTitle>
            <DialogDescription>
              {t("Запомнит формат, качество и SponsorBlock для следующих загрузок.")}
            </DialogDescription>
          </DialogHeader>
          <FormField
            label={t("Название")}
            value={name}
            autoFocus
            placeholder={t("Например, MP3 для машины")}
            onChange={(event) => setName(event.target.value)}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("Отмена")}
            </Button>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              {t("Сохранить")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
