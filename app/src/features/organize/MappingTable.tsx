import { TriangleAlert } from "lucide-react"
import type { Candidate, GroupFile } from "@/api/organize"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import { DURATION_TOLERANCE, formatDiff, mapFiles, trackNumber } from "./labels"

/** Сколько треков без файла назвать по имени: у сборника их бывает три десятка. */
const MISSING_SHOWN = 5

/** Какой файл ляжет на какой трек выбранного релиза; далёкие длительности и пропуски подсвечены. */
export function MappingTable({ files, candidate }: { files: GroupFile[]; candidate: Candidate }) {
  const t = useT()
  const { rows, missing } = mapFiles(files, candidate)
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full table-fixed text-small">
        <caption className="sr-only">{t("Сопоставление файлов с треками релиза")}</caption>
        <thead className="bg-muted/50 text-caption text-muted-foreground">
          <tr>
            <th scope="col" className="w-1/2 px-3 py-2 text-left font-medium">
              {t("Файл")}
            </th>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              {t("Трек релиза")}
            </th>
            <th scope="col" className="w-24 px-3 py-2 text-right font-medium">
              {t("Разница")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.file.path} className={cn("border-t border-border", !row.track && "bg-warning/8")}>
              <td className="truncate px-3 py-1.5" title={row.file.name}>
                {row.file.name}
              </td>
              <td className="truncate px-3 py-1.5">
                {row.track ? (
                  `${trackNumber(row.track)}. ${row.track.title}`
                ) : (
                  <span className="font-medium text-warning">{t("Не сопоставлен")}</span>
                )}
              </td>
              <td
                className={cn(
                  "px-3 py-1.5 text-right tabular-nums",
                  row.far ? "font-medium text-warning" : "text-muted-foreground",
                )}
              >
                {row.diff !== null && (
                  <span className="inline-flex items-center justify-end gap-1">
                    {row.far && (
                      <TriangleAlert
                        role="img"
                        aria-label={t("Расхождение больше {seconds} с", { seconds: DURATION_TOLERANCE })}
                        className="size-3.5"
                        strokeWidth={1.75}
                      />
                    )}
                    {formatDiff(row.diff)}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {missing.length > 0 && (
        <p className="border-t border-border px-3 py-2 text-caption text-muted-foreground">
          {missing.length > MISSING_SHOWN
            ? t("Без файла ({count}): ", { count: missing.length })
            : t("Без файла: ")}
          {missing
            .slice(0, MISSING_SHOWN)
            .map((track) => `${trackNumber(track)}. ${track.title}`)
            .join(", ")}
          {missing.length > MISSING_SHOWN && t(" и ещё {count}", { count: missing.length - MISSING_SHOWN })}
        </p>
      )}
    </div>
  )
}
