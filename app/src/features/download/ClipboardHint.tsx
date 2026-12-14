import { ClipboardPaste, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { displayUrl } from "@/lib/url"
import { useDownload } from "./store"

/** Подсказка при фокусе окна: в буфере ссылка, её можно открыть одним нажатием. */
export function ClipboardHint() {
  const t = useT()
  const url = useDownload((state) => state.clipboardUrl)
  const openUrls = useDownload((state) => state.openUrls)
  const dismiss = useDownload((state) => state.dismissClipboard)
  if (!url) return null
  return (
    <div
      role="status"
      className="mt-3 flex items-center gap-3 rounded-lg border border-primary/25 bg-primary/8 px-3 py-2 text-small animate-rise-in"
    >
      <ClipboardPaste className="size-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
      <span className="shrink-0 text-muted-foreground">{t("В буфере ссылка")}</span>
      <span className="min-w-0 flex-1 truncate font-medium" title={url}>
        {displayUrl(url)}
      </span>
      <Button
        size="sm"
        onClick={() => {
          dismiss()
          openUrls([url])
        }}
      >
        {t("Вставить")}
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={t("Скрыть подсказку")}
        title={t("Скрыть подсказку")}
        onClick={dismiss}
      >
        <X />
      </Button>
    </div>
  )
}
