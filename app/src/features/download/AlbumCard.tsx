import type { ChangeEvent } from "react"
import { FormField } from "@/components/common/FormField"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import type { AlbumFields } from "./tags"

interface AlbumCardProps {
  value: AlbumFields
  onChange: (value: AlbumFields) => void
}

/** Метаданные альбома для режима «Как альбом». */
export function AlbumCard({ value, onChange }: AlbumCardProps) {
  const bind = (key: keyof AlbumFields) => ({
    value: value[key],
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange({ ...value, [key]: event.target.value }),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Альбом</CardTitle>
        <CardDescription>Порядок треков даст номера, опознание будет искать один релиз</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">
        <FormField label="Название альбома" className="col-span-2" {...bind("album")} />
        <FormField label="Исполнитель альбома" {...bind("albumartist")} />
        <FormField label="Год" inputMode="numeric" placeholder="1999" {...bind("year")} />
      </CardContent>
    </Card>
  )
}
