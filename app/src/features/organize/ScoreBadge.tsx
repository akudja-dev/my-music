import { CircleAlert, CircleCheck, CircleHelp } from "lucide-react"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useT } from "@/i18n/useT"
import { formatPercent } from "@/lib/format"
import { breakdownRows, formatSigned, scoreTone } from "./labels"
import { useThresholds } from "./useThresholds"

const ICONS = { success: CircleCheck, warning: CircleHelp, destructive: CircleAlert } as const
const VERDICT = { success: "надёжно", warning: "спорно", destructive: "слабо" } as const

interface ScoreBadgeProps {
  score: number
  breakdown: Record<string, number>
}

/** Скор совпадения иконкой, цветом и процентом; по нажатию разбивка по частям. */
export function ScoreBadge({ score, breakdown }: ScoreBadgeProps) {
  const t = useT()
  const tone = scoreTone(score, useThresholds())
  const percent = formatPercent(score)
  const rows = breakdownRows(breakdown)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("Совпадение {percent}, {verdict}: разбивка", { percent, verdict: t(VERDICT[tone]) })}
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <StatusBadge tone={tone} icon={ICONS[tone]} className="tabular-nums">
            {percent}
          </StatusBadge>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72">
        <p className="text-small font-medium">{t("Из чего сложился скор")}</p>
        {rows.length ? (
          <ul className="mt-3 grid grid-cols-1 gap-2.5">
            {rows.map((row) => (
              <li key={row.key}>
                <div className="flex items-baseline justify-between gap-3 text-caption">
                  <span className="truncate text-muted-foreground">{row.label}</span>
                  <span className="font-medium tabular-nums">
                    {row.signed ? formatSigned(row.value) : formatPercent(row.value)}
                  </span>
                </div>
                {!row.signed && <ProgressBar value={row.value} label={row.label} className="mt-1" />}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-caption text-muted-foreground">{t("Разбивки нет: релиз указан вручную")}</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
