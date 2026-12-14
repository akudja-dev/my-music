import type { ChangeEvent } from "react"
import { FormField } from "@/components/common/FormField"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useT } from "@/i18n/useT"
import type { EditableTags } from "./tags"

interface MetadataCardProps {
  tags: EditableTags
  onChange: (tags: EditableTags) => void
}

/** Теги до загрузки: название, исполнитель, альбом, год, номер трека. */
export function MetadataCard({ tags, onChange }: MetadataCardProps) {
  const t = useT()
  const bind = (key: keyof EditableTags) => ({
    value: tags[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange({ ...tags, [key]: event.target.value }),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Метаданные")}</CardTitle>
        <CardDescription>
          {t("Попадут в теги файла; организация может уточнить их по MusicBrainz")}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <FormField label={t("Название")} className="col-span-2" {...bind("title")} />
        <FormField label={t("Исполнитель")} className="col-span-2" {...bind("artist")} />
        <FormField label={t("Альбом")} className="col-span-2" {...bind("album")} />
        <FormField label={t("Год")} inputMode="numeric" placeholder="2001" {...bind("year")} />
        <FormField label={t("Номер трека")} inputMode="numeric" {...bind("tracknumber")} />
      </CardContent>
    </Card>
  )
}
