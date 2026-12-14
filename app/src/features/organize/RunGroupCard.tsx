import { ArrowRight, ChevronDown, CircleCheck, ImageIcon } from "lucide-react"
import { memo, useState } from "react"
import { releaseCoverUrl } from "@/api/client"
import type { Group } from "@/api/organize"
import type { Plan } from "@/api/runs"
import { CoverArt } from "@/components/common/CoverArt"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { useT } from "@/i18n/useT"
import { FILES, capitalize, countLabel } from "@/lib/format"
import { cn } from "@/lib/utils"
import { fileName, formatTagValue, groupStatus, prettyPath, relativeTo, selectable, tagFieldLabel } from "./runLabels"
import { ScoreBadge } from "./ScoreBadge"

interface RunGroupCardProps {
  group: Group
  /** Корень разбора: «было» показывается относительно него. */
  root: string
  selected: boolean
  /** Колбэки принимают id группы: ссылка стабильна и memo не ломается на каждом тике прогресса. */
  onToggle: (groupId: string, selected: boolean) => void
  onDecide: (groupId: string) => void
}

/** Группа плана: обложка, было и станет, статус и скор, отметка; раскрывается до файлов и тегов. */
export const RunGroupCard = memo(function RunGroupCard({ group, root, selected, onToggle, onDecide }: RunGroupCardProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const status = groupStatus(group.status)
  const match = group.match
  const plan = group.plan
  const cover = match?.release_id ? releaseCoverUrl(match.release_id, match.artist, match.title) : (plan?.cover_url ?? null)
  return (
    <article
      aria-label={group.title}
      className={cn("p-3", group.applied && "opacity-75")}
    >
      <div className="flex items-center gap-3">
        {selectable(group) ? (
          <Checkbox
            aria-label={t("Применить: {title}", { title: group.title })}
            checked={selected}
            onCheckedChange={(value) => onToggle(group.group_id, value === true)}
          />
        ) : (
          <span className="size-4 shrink-0" aria-hidden="true" />
        )}
        <CoverArt src={cover} className="size-12" rounded="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{group.title}</p>
          <p className="flex min-w-0 items-center gap-1.5 text-small text-muted-foreground">
            <span className="truncate" title={group.source_dir}>
              {relativeTo(group.source_dir, root)}, {countLabel(group.files.length, FILES)}
            </span>
            {plan?.target_dir && (
              <>
                <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="sr-only">{t("станет")}</span>
                <span className="truncate text-foreground">{prettyPath(plan.target_dir)}</span>
              </>
            )}
          </p>
          {group.reason && <p className="truncate text-caption text-muted-foreground">{capitalize(group.reason)}</p>}
        </div>
        {group.applied ? (
          <StatusBadge tone="success" icon={CircleCheck}>
            {t("Применено")}
          </StatusBadge>
        ) : (
          <StatusBadge tone={status.tone} icon={status.icon}>
            {status.label}
          </StatusBadge>
        )}
        {match && <ScoreBadge score={match.score} breakdown={match.breakdown} />}
        {group.status === "ask" && !group.applied && (
          <Button size="sm" onClick={() => onDecide(group.group_id)}>
            {t("Выбрать релиз")}
          </Button>
        )}
        {group.status === "unsorted" && !group.applied && (
          <Button size="sm" variant="outline" onClick={() => onDecide(group.group_id)}>
            {t("Указать релиз")}
          </Button>
        )}
        {plan && plan.tracks.length > 0 && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={open ? t("Свернуть файлы") : t("Показать файлы")}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <ChevronDown className={cn("transition-transform duration-180", open && "rotate-180")} />
          </Button>
        )}
      </div>
      {open && plan && <PlanFiles plan={plan} />}
    </article>
  )
})

/** Файлы группы: старое имя, новый путь относительно библиотеки, изменённые теги, новая обложка. */
function PlanFiles({ plan }: { plan: Plan }) {
  const t = useT()
  return (
    <ul aria-label={t("Файлы группы")} className="mt-3 grid grid-cols-1 gap-2 border-t border-border pt-3">
      {plan.tracks.map((track) => (
        <li key={track.source} className="grid grid-cols-1 gap-1 text-small">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate text-muted-foreground" title={track.source}>
              {fileName(track.source)}
            </span>
            <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate font-mono text-caption" title={track.target}>
              {track.moves ? track.target_relative : t("остаётся на месте")}
            </span>
            {track.new_art && (
              <StatusBadge tone="info" icon={ImageIcon}>
                {t("Новая обложка")}
              </StatusBadge>
            )}
          </p>
          {track.changes.length > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-0.5 pl-1 text-caption text-muted-foreground">
              {track.changes.map((change) => (
                <li key={change.field}>
                  {tagFieldLabel(change.field)}: {formatTagValue(change.old)} {"->"}{" "}
                  <span className="text-foreground">{formatTagValue(change.new)}</span>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}
