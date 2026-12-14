import { toast } from "sonner"
import type { Notice } from "@/api/types"
import { t } from "@/i18n"
import { notifyInBackground } from "@/lib/platform"
import type { Section } from "@/stores/navigation"

/** Сообщение бэкенда: тост, а для «нужно решение» ещё и уведомление Windows, если окно в фоне. */
export function showNotice(notice: Notice, navigate: (section: Section, tab?: string) => void): void {
  const needsDecision = notice.kind === "needs_decision"
  const action = needsDecision ? { label: t("Открыть"), onClick: () => navigate("organize", "decisions") } : undefined
  const show = notice.level === "error" ? toast.error : notice.level === "warning" ? toast.warning : toast.info
  show(notice.message, { action })
  if (needsDecision) void notifyInBackground(t("Нужно выбрать релиз"), notice.message)
}
