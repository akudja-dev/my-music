import { ArrowRight, Download, LoaderCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"

interface DownloadBarProps {
  steps: readonly string[]
  label: string
  busy?: boolean
  disabled?: boolean
  onDownload: () => void
}

/** Закреплённая панель внизу превью: что произойдёт с файлом и кнопка «Скачать». */
export function DownloadBar({ steps, label, busy = false, disabled = false, onDownload }: DownloadBarProps) {
  const t = useT()
  return (
    <div className="sticky bottom-0 z-10 -mx-8 mt-6 -mb-12 border-t border-border bg-background/85 px-8 py-3 backdrop-blur-md">
      <div className="flex items-center gap-4">
        <ol
          aria-label={t("Что произойдёт")}
          className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-small text-muted-foreground"
        >
          {steps.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              {index > 0 && <ArrowRight className="size-3.5 shrink-0" aria-hidden="true" />}
              <span className={index === 0 ? "text-foreground" : undefined}>{step}</span>
            </li>
          ))}
        </ol>
        <Button size="lg" disabled={disabled || busy} onClick={onDownload} className="shrink-0">
          {busy ? <LoaderCircle className="animate-spin" /> : <Download />}
          {label}
        </Button>
      </div>
    </div>
  )
}
