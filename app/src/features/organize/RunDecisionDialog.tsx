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
import { useT } from "@/i18n/useT"
import { CandidateCard } from "./CandidateCard"
import { GroupFiles } from "./GroupFiles"
import { parseReleaseId } from "./labels"
import { MappingTable } from "./MappingTable"

interface RunDecisionDialogProps {
  group: Group | null
  pending: boolean
  onOpenChange: (open: boolean) => void
  onChoose: (choice: Choice) => void
}

/** Решение по группе разбора: выбор попадает в план, файлы меняются только при применении. */
export function RunDecisionDialog({ group, pending, onOpenChange, onChoose }: RunDecisionDialogProps) {
  const t = useT()
  const found = (group?.alternatives.length ?? 0) > 0
  return (
    <Dialog open={group !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{group?.title ?? t("Спорная группа")}</DialogTitle>
          <DialogDescription>
            {!found && t("Релиз не найден: укажите его ссылкой MusicBrainz или примите файлы как есть. ")}
            {t("Выбор попадёт в план; файлы изменятся, только когда вы примените план.")}
          </DialogDescription>
        </DialogHeader>
        {group && <DecisionBody group={group} pending={pending} onChoose={onChoose} />}
      </DialogContent>
    </Dialog>
  )
}

/** Как есть можно принять, только если у каждого файла есть исполнитель и название. */
function canAccept(group: Group): boolean {
  return group.files.every((file) => Boolean(file.title?.trim() && file.artist?.trim()))
}

function DecisionBody({ group, pending, onChoose }: { group: Group; pending: boolean; onChoose: (choice: Choice) => void }) {
  const t = useT()
  const [picked, setPicked] = useState(0)
  const [text, setText] = useState("")
  const candidates = group.alternatives.slice(0, 5)
  const chosen = candidates[picked] ?? null
  const releaseId = parseReleaseId(text)
  const acceptable = canAccept(group)
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="grid max-h-[50vh] grid-cols-1 gap-2 overflow-y-auto pr-1">
        {candidates.length === 0 && <GroupFiles files={group.files} />}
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
          <Label htmlFor="run-release">
            {candidates.length > 0 ? t("Или ссылка на релиз MusicBrainz") : t("Ссылка на релиз MusicBrainz")}
          </Label>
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
          {t("Указать")}
        </Button>
      </form>
      <DialogFooter>
        <Button variant="outline" disabled={pending} onClick={() => onChoose({ kind: "skip" })}>
          {t("Пропустить")}
        </Button>
        <Button
          variant="outline"
          disabled={!acceptable || pending}
          title={acceptable ? undefined : t("Нужны исполнитель и название у каждого файла")}
          onClick={() => onChoose({ kind: "accept" })}
        >
          {t("Принять как есть")}
        </Button>
        {chosen && (
          // Название бывает длиннее окна: кнопка сжимается, полный текст остаётся в подсказке.
          <Button
            className="min-w-0 shrink"
            title={t("Выбрать «{title}»", { title: chosen.title })}
            disabled={pending}
            onClick={() => onChoose({ kind: "release", value: chosen.release_id })}
          >
            {pending && <LoaderCircle className="animate-spin" />}
            <span className="truncate">{t("Выбрать «{title}»", { title: chosen.title })}</span>
          </Button>
        )}
      </DialogFooter>
    </div>
  )
}
