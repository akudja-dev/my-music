import { ExternalLink } from "lucide-react"
import { releaseCoverUrl } from "@/api/client"
import type { Candidate } from "@/api/organize"
import { CoverArt } from "@/components/common/CoverArt"
import { IconAction } from "@/components/common/IconAction"
import { Kbd } from "@/components/common/Kbd"
import { useT } from "@/i18n/useT"
import { openUrl } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { candidateFacts } from "./labels"
import { ScoreBadge } from "./ScoreBadge"

interface CandidateCardProps {
  candidate: Candidate
  /** Место в списке с нуля: клавиша выбора на единицу больше. */
  index: number
  selected: boolean
  onSelect: () => void
}

/** Кандидат-релиз: обложка, альбом и исполнитель, факты, скор с разбивкой, ссылка на MusicBrainz. */
export function CandidateCard({ candidate, index, selected, onSelect }: CandidateCardProps) {
  const t = useT()
  const musicbrainz = candidate.musicbrainz_url
  const cover = candidate.release_id
    ? releaseCoverUrl(candidate.release_id, candidate.artist, candidate.title)
    : candidate.cover_url
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border p-1.5 pr-2.5 transition-colors duration-120",
        selected ? "border-primary bg-primary/8" : "border-border bg-card hover:bg-accent/60",
      )}
    >
      <button
        type="button"
        data-candidate=""
        aria-pressed={selected}
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Kbd className={cn("w-5 justify-center", selected && "border-primary/40 text-primary")}>{index + 1}</Kbd>
        <CoverArt src={cover} className="size-14" rounded="lg" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{candidate.title}</span>
          <span className="block truncate text-small text-muted-foreground">{candidate.artist}</span>
          <span className="mt-0.5 block truncate text-caption text-muted-foreground">
            {candidateFacts(candidate).join(" · ")}
          </span>
        </span>
      </button>
      <ScoreBadge score={candidate.score} breakdown={candidate.breakdown} />
      {musicbrainz && (
        <IconAction label={t("Открыть в MusicBrainz")} icon={ExternalLink} onClick={() => void openUrl(musicbrainz)} />
      )}
    </div>
  )
}
