import type { GroupFile } from "@/api/organize"
import { PlayButton } from "@/features/player/PlayButton"
import { formatDuration } from "@/lib/format"
import { fileTags } from "./labels"
import { fileTrack } from "./tracks"

/** Файлы спорной группы: имя, текущие теги, длительность, прослушивание. */
export function GroupFiles({ files }: { files: GroupFile[] }) {
  return (
    <ol aria-label="Файлы группы" className="overflow-hidden rounded-xl border border-border bg-card">
      {files.map((file, index) => (
        <li key={file.path} className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0">
          <span className="w-5 shrink-0 text-right text-caption text-muted-foreground tabular-nums">{index + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-small font-medium" title={file.name}>
              {file.name}
            </p>
            <p className="truncate text-caption text-muted-foreground">{fileTags(file)}</p>
          </div>
          <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
            {formatDuration(file.duration)}
          </span>
          <PlayButton size="sm" track={fileTrack(file.path, file.title ?? file.name, file.artist, file.has_art)} />
        </li>
      ))}
    </ol>
  )
}
