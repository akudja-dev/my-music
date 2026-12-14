import { Link2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useT } from "@/i18n/useT"
import { parseInput } from "@/lib/url"
import { cn } from "@/lib/utils"
import { useDownload } from "./store"

interface LinkInputProps {
  compact?: boolean
  autoFocus?: boolean
}

/** Поле ссылки или запроса: Enter открывает, Shift+Enter переносит строку для нескольких ссылок. */
export function LinkInput({ compact = false, autoFocus = false }: LinkInputProps) {
  const t = useT()
  const input = useDownload((state) => state.input)
  const setInput = useDownload((state) => state.setInput)
  const submit = useDownload((state) => state.submit)
  const parsed = parseInput(input)
  const count = parsed.kind === "urls" ? parsed.urls.length : 0
  const action = count > 1 ? t("Открыть {count}", { count }) : count === 1 ? t("Открыть") : t("Найти")
  const Icon = parsed.kind === "urls" ? Link2 : Search

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
      className={cn(
        "flex items-start gap-2 rounded-xl border border-border bg-card shadow-sm transition-[border-color,box-shadow] duration-120 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20",
        compact ? "p-1.5" : "p-2.5",
      )}
    >
      <Icon
        className={cn("ml-2 shrink-0 text-muted-foreground", compact ? "mt-2 size-4" : "mt-3 size-5")}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <Textarea
        aria-label={t("Ссылка или поисковый запрос")}
        placeholder={t("Вставьте ссылку или введите запрос")}
        value={input}
        autoFocus={autoFocus}
        rows={1}
        onChange={(event) => setInput(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
          }
        }}
        className={cn(
          "max-h-40 min-h-0 flex-1 resize-none border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 dark:bg-transparent",
          compact ? "py-1.5 text-body md:text-body" : "py-2 text-subtitle md:text-subtitle",
        )}
      />
      <Button type="submit" size={compact ? "default" : "lg"} disabled={parsed.kind === "empty"} className="shrink-0">
        {action}
      </Button>
    </form>
  )
}
