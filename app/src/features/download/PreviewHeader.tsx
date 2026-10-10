import type { ReactNode } from "react"
import { CoverArt } from "@/components/common/CoverArt"
import { PlayButton } from "@/features/player/PlayButton"
import { PlayerProgress } from "@/features/player/PlayerProgress"
import type { PlayerTrack } from "@/features/player/store"
import { cn } from "@/lib/utils"

interface PreviewHeaderProps {
  cover: string | null
  title: string
  subtitle?: string | null
  badges?: ReactNode
  play?: PlayerTrack | null
  size?: "lg" | "md"
  children?: ReactNode
}

/** Шапка превью: обложка, под ней сильно размытая копия, название, бейджи, прослушивание. */
export function PreviewHeader({ cover, title, subtitle, badges, play, size = "lg", children }: PreviewHeaderProps) {
  return (
    <header className="relative isolate overflow-hidden rounded-2xl border border-border">
      {cover && (
        <img
          src={cover}
          alt=""
          aria-hidden="true"
          draggable={false}
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 -z-10 size-full scale-125 object-cover opacity-35 blur-3xl saturate-150"
        />
      )}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-b from-background/10 to-background/70" />
      <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-end">
        <div className="relative shrink-0">
          <CoverArt src={cover} rounded="xl" className={cn("shadow-2xl", size === "lg" ? "size-60" : "size-40")} />
          {play && <PlayButton track={play} size="lg" className="absolute right-3 bottom-3" />}
        </div>
        <div className="min-w-0 flex-1 pb-1">
          <h2 className="line-clamp-2 text-display leading-tight font-semibold tracking-tight">{title}</h2>
          {subtitle && <p className="mt-1 truncate text-subtitle text-muted-foreground">{subtitle}</p>}
          {badges && <div className="mt-4 flex flex-wrap items-center gap-2">{badges}</div>}
          {play && <PlayerProgress trackId={play.id} className="mt-4 max-w-md" />}
          {children}
        </div>
      </div>
    </header>
  )
}
