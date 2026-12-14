import { OctagonAlert } from "lucide-react"
import { toast } from "sonner"
import { ApiError, api, call } from "@/api/client"
import { Button } from "@/components/ui/button"
import { t } from "@/i18n"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import { type Section, useNavigation } from "@/stores/navigation"
import { errorMessage } from "@/lib/errors"

export interface NoticeAction {
  label: string
  run: () => void | Promise<void>
}

type Navigate = (section: Section, tab?: string) => void

/** Кнопки по коду действия из ошибки бэкенда (ACTIONS в downloads/errors.py) и «Повторить». */
export function errorActions(action: string | null, navigate: Navigate, onRetry?: () => void): NoticeAction[] {
  const actions: NoticeAction[] = []
  switch (action) {
    case "enable_cookies":
      actions.push({ label: t("Настроить cookies"), run: () => navigate("settings", "download") })
      break
    case "set_proxy":
      actions.push({ label: t("Настроить прокси"), run: () => navigate("settings", "download") })
      break
    case "open_tools":
      actions.push({ label: t("Открыть инструменты"), run: () => navigate("settings", "tools") })
      break
    case "update_ytdlp":
      actions.push({
        label: t("Обновить yt-dlp"),
        run: async () => {
          await call(() => api().POST("/api/tools/ytdlp/update"))
          toast.info(t("Обновление yt-dlp запущено, ход виден в настройках, раздел «Инструменты»"))
        },
      })
      break
    case "open_settings":
      actions.push({ label: t("Открыть настройки"), run: () => navigate("settings") })
      break
  }
  if (onRetry) actions.push({ label: t("Повторить"), run: onRetry })
  return actions
}

interface ErrorNoticeProps {
  error: unknown
  onRetry?: () => void
  className?: string
}

/** Ошибка с понятным текстом и действием: что делать дальше, а не только что сломалось. */
export function ErrorNotice({ error, onRetry, className }: ErrorNoticeProps) {
  const t = useT()
  const navigate = useNavigation((state) => state.navigate)
  const info = error instanceof ApiError ? error.info : null
  const message = errorMessage(error, t("Неизвестная ошибка"))
  const actions = errorActions(info?.action ?? null, navigate, onRetry)
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-4 animate-rise-in",
        className,
      )}
    >
      <OctagonAlert className="mt-0.5 size-5 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{message}</p>
        {actions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {actions.map((action, index) => (
              <Button
                key={action.label}
                size="sm"
                variant={index === 0 ? "default" : "outline"}
                onClick={() =>
                  void Promise.resolve(action.run()).catch((cause: unknown) =>
                    toast.error(errorMessage(cause, String(cause))),
                  )
                }
              >
                {action.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
