import { OctagonAlert } from "lucide-react"
import { toast } from "sonner"
import type { ErrorInfo } from "@/api/types"
import { errorActions } from "@/components/common/ErrorNotice"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { errorMessage } from "@/lib/errors"

interface ItemErrorProps {
  error: ErrorInfo
  onRetry?: () => void
  compact?: boolean
}

/** Ошибка загрузки трека: понятный текст и действие (cookies, прокси, инструменты, повтор). */
export function ItemError({ error, onRetry, compact = false }: ItemErrorProps) {
  const t = useT()
  const navigate = useNavigation((state) => state.navigate)
  const actions = errorActions(error.action, navigate, onRetry)
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-lg bg-destructive/8 text-small",
        compact ? "mt-1 px-2 py-1" : "mt-3 px-3 py-2",
      )}
    >
      <OctagonAlert className="size-4 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
      <span className="min-w-0 flex-1">{error.message}</span>
      {actions.map((action) => (
        <Button
          key={action.label}
          size="xs"
          variant="outline"
          onClick={() =>
            void Promise.resolve(action.run()).catch((cause: unknown) =>
              toast.error(errorMessage(cause, String(cause))),
            )
          }
        >
          {t(action.label)}
        </Button>
      ))}
    </div>
  )
}
