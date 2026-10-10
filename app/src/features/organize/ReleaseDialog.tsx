import { LoaderCircle } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { parseReleaseId } from "./labels"

interface ReleaseDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  description: string
  pending: boolean
  onSubmit: (releaseId: string) => void
}

/** «Указать релиз»: ссылка или ID релиза MusicBrainz, проверка до отправки. */
export function ReleaseDialog({ open, onOpenChange, description, pending, onSubmit }: ReleaseDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Указать релиз</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <ReleaseForm pending={pending} onCancel={() => onOpenChange(false)} onSubmit={onSubmit} />
      </DialogContent>
    </Dialog>
  )
}

interface ReleaseFormProps {
  pending: boolean
  onCancel: () => void
  onSubmit: (releaseId: string) => void
}

/** Форма живёт, пока диалог открыт: при следующем открытии поле снова пустое. */
function ReleaseForm({ pending, onCancel, onSubmit }: ReleaseFormProps) {
  const [text, setText] = useState("")
  const releaseId = parseReleaseId(text)
  const invalid = text.trim() !== "" && releaseId === null
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (releaseId && !pending) onSubmit(releaseId)
      }}
      className="grid grid-cols-1 gap-4"
    >
      <div className="grid grid-cols-1 gap-1.5">
        <Label htmlFor="release-id">Ссылка или ID релиза</Label>
        <Input
          id="release-id"
          autoFocus
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="https://musicbrainz.org/release/..."
          aria-invalid={invalid}
          aria-describedby="release-hint"
        />
        <p id="release-hint" className={cn("text-caption", invalid ? "text-destructive" : "text-muted-foreground")}>
          {invalid
            ? "Нужна ссылка на релиз: musicbrainz.org/release/..., а не на исполнителя или запись"
            : "Откройте релиз на musicbrainz.org и скопируйте адрес страницы"}
        </p>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Отмена
        </Button>
        <Button type="submit" disabled={!releaseId || pending}>
          {pending && <LoaderCircle className="animate-spin" />}
          Применить
        </Button>
      </DialogFooter>
    </form>
  )
}
