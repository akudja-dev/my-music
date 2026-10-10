import { LoaderCircle } from "lucide-react"
import { useState } from "react"
import type { Choice, Group } from "@/api/organize"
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
import { CandidateCard } from "./CandidateCard"
import { parseReleaseId } from "./labels"
import { MappingTable } from "./MappingTable"

interface RunDecisionDialogProps {
  group: Group | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onChoose: (choice: Choice) => void
}

/** Выбор релиза для спорной группы разбора: выбор попадает в план, файлы меняются только при применении. */
export function RunDecisionDialog({ group, pending, onOpenChange, onChoose }: RunDecisionDialogProps) {
  return (
    <Dialog open={group !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{group?.title ?? "Спорная группа"}</DialogTitle>
          <DialogDescription>Выбор попадёт в план; файлы изменятся, только когда вы примените план.</DialogDescription>
        </DialogHeader>
        {group && <DecisionBody group={group} pending={pending} onChoose={onChoose} />}
      </DialogContent>
    </Dialog>
  )
}

function DecisionBody({ group, pending, onChoose }: { group: Group; pending: boolean; onChoose: (choice: Choice) => void }) {
  const [picked, setPicked] = useState(0)
  const [text, setText] = useState("")
  const candidates = group.alternatives.slice(0, 5)
  const chosen = candidates[picked] ?? null
  const releaseId = parseReleaseId(text)
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid max-h-[50vh] grid-cols-1 gap-2 overflow-y-auto pr-1">
        {candidates.map((candidate, index) => (
          <CandidateCard
            key={candidate.release_id}
            candidate={candidate}
            index={index}
            selected={index === picked}
            onSelect={() => setPicked(index)}
          />
        ))}
        {chosen && <MappingTable files={group.files} candidate={chosen} />}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (releaseId && !pending) onChoose({ kind: "musicbrainz", value: releaseId })
        }}
        className="flex items-end gap-2"
      >
        <div className="grid flex-1 grid-cols-1 gap-1.5">
          <Label htmlFor="run-release">Или ссылка на релиз MusicBrainz</Label>
          <Input
            id="run-release"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="https://musicbrainz.org/release/..."
            autoComplete="off"
            spellCheck={false}
            aria-invalid={text.trim() !== "" && releaseId === null}
          />
        </div>
        <Button type="submit" variant="outline" disabled={!releaseId || pending}>
          Указать
        </Button>
      </form>
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={() => onChoose({ kind: "skip" })}>
          Пропустить
        </Button>
        <Button
          disabled={!chosen || pending}
          onClick={() => {
            if (chosen) onChoose({ kind: "release", value: chosen.release_id })
          }}
        >
          {pending && <LoaderCircle className="animate-spin" />}
          Выбрать «{chosen?.title ?? "релиз"}»
        </Button>
      </DialogFooter>
    </div>
  )
}
