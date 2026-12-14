import type { QueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { restartBackend } from "@/api/backend"
import { keys } from "@/api/queries"
import { toolLabel } from "@/features/settings/labels"
import { t } from "@/i18n"
import { isTauri } from "@/lib/platform"
import { type ToolInstall, type YtdlpUpdate, useToolsActivity } from "@/stores/toolsActivity"

/** Ход установки программы: в стор для её строки, итог тостом, список программ перечитывается. */
export function onToolInstall(client: QueryClient, event: ToolInstall): void {
  useToolsActivity.getState().onInstall(event)
  if (event.state === "done") {
    void client.invalidateQueries({ queryKey: keys.tools })
    toast.success(t("{tool} установлен", { tool: toolLabel(event.name) }))
  } else if (event.state === "error") {
    void client.invalidateQueries({ queryKey: keys.tools })
    toast.error(
      t("Не удалось установить {tool}: {reason}", {
        tool: toolLabel(event.name),
        reason: event.message ?? t("причина неизвестна"),
      }),
    )
  }
}

/** Обновление yt-dlp: новая версия начинает работать после перезапуска сервиса. */
export function onYtdlpUpdate(client: QueryClient, event: YtdlpUpdate): void {
  useToolsActivity.getState().onYtdlp(event)
  if (event.state === "done") {
    void client.invalidateQueries({ queryKey: keys.tools })
    void client.invalidateQueries({ queryKey: keys.health })
    toast.success(t("yt-dlp обновлён: новая версия заработает после перезапуска сервиса"), {
      action: isTauri() ? { label: t("Перезапустить"), onClick: () => void restartBackend() } : undefined,
    })
  } else if (event.state === "error") {
    toast.error(t("Не удалось обновить yt-dlp: {reason}", { reason: event.message ?? t("причина неизвестна") }))
  }
}
