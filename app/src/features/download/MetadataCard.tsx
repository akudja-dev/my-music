import type { ChangeEvent } from "react"
import { FormField } from "@/components/common/FormField"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { EditableTags } from "./tags"

interface MetadataCardProps {
  tags: EditableTags
  onChange: (tags: EditableTags) => void
}

/** Теги до загрузки: название, исполнитель, альбом, год, номер трека. */
export function MetadataCard({ tags, onChange }: MetadataCardProps) {
  const bind = (key: keyof EditableTags) => ({
    value: tags[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange({ ...tags, [key]: event.target.value }),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Метаданные</CardTitle>
        <CardDescription>Попадут в теги файла; организация может уточнить их по MusicBrainz</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <FormField label="Название" className="col-span-2" {...bind("title")} />
        <FormField label="Исполнитель" className="col-span-2" {...bind("artist")} />
        <FormField label="Альбом" className="col-span-2" {...bind("album")} />
        <FormField label="Год" inputMode="numeric" placeholder="2001" {...bind("year")} />
        <FormField label="Номер трека" inputMode="numeric" {...bind("tracknumber")} />
      </CardContent>
    </Card>
  )
}
