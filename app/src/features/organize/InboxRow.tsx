import {
  Check,
  CircleHelp,
  Disc3,
  ExternalLink,
  Fingerprint,
  FolderOpen,
  Info,
  MoreHorizontal,
  ScanSearch,
  Trash2,
} from "lucide-react"
import { fileCoverUrl } from "@/api/client"
import type { InboxFile } from "@/api/organize"
import { CoverArt } from "@/components/common/CoverArt"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PlayButton } from "@/features/player/PlayButton"
import { useT } from "@/i18n/useT"
import { capitalize, formatRelative } from "@/lib/format"
import { openUrl, revealPath } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { canAcceptAsIs, fileDuration, inboxTitle, sourceHost } from "./labels"
import { fileTrack } from "./tracks"

export type InboxAction = "identify" | "fingerprint" | "release" | "accept" | "trash"

interface InboxRowProps {
  file: InboxFile
  selected: boolean
  onSelect: (selected: boolean) => void
  onAction: (action: InboxAction) => void
  onDecide: () => void
}

/** Строка входящих: флажок, обложка, теги или имя файла, причина, длительность, прослушивание, меню действий. */
export function InboxRow({ file, selected, onSelect, onAction, onDecide }: InboxRowProps) {
  const t = useT()
  const title = inboxTitle(file)
  const meta = [file.artist, file.album].filter(Boolean).join(" · ")
  const source = file.source_url
  const details = [meta || file.relative, sourceHost(source)].filter(Boolean).join(" · ")
  const acceptable = canAcceptAsIs(file)
  return (
    <li
      className={cn(
        "flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0",
        selected && "bg-primary/5",
      )}
    >
      <Checkbox
        aria-label={t("Выбрать: {title}", { title })}
        checked={selected}
        onCheckedChange={(value) => onSelect(value === true)}
      />
      <CoverArt src={file.has_art ? fileCoverUrl(file.path) : null} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-small text-muted-foreground" title={file.relative}>
          {details}
        </p>
      </div>
      {file.pending_decision ? (
        <button
          type="button"
          onClick={onDecide}
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <StatusBadge tone="warning" icon={CircleHelp}>
            {t("Требует решения")}
          </StatusBadge>
        </button>
      ) : file.note ? (
        <StatusBadge tone="muted" icon={Info} className="max-w-56">
          <span className="min-w-0 truncate">{capitalize(file.note)}</span>
        </StatusBadge>
      ) : null}
      <span className="w-12 shrink-0 text-right text-caption text-muted-foreground tabular-nums">
        {fileDuration(file.duration)}
      </span>
      <span className="hidden w-28 shrink-0 text-right text-caption text-muted-foreground xl:block">
        {formatRelative(file.modified)}
      </span>
      <PlayButton size="sm" track={fileTrack(file.path, title, file.artist, file.has_art)} />
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button size="icon-sm" variant="ghost" aria-label={t("Действия: {title}", { title })}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuItem onSelect={() => onAction("identify")}>
            <ScanSearch />
            {t("Опознать заново")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAction("fingerprint")}>
            <Fingerprint />
            {t("Опознать по отпечатку")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAction("release")}>
            <Disc3 />
            {t("Указать релиз...")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!acceptable} onSelect={() => onAction("accept")}>
            <Check />
            {acceptable ? t("Принять как есть") : t("Принять как есть: нет исполнителя или названия")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void revealPath(file.path)}>
            <FolderOpen />
            {t("Показать в проводнике")}
          </DropdownMenuItem>
          {source && (
            <DropdownMenuItem onSelect={() => void openUrl(source)}>
              <ExternalLink />
              {t("Открыть источник")}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => onAction("trash")}>
            <Trash2 />
            {t("В корзину")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}
