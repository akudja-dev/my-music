import { toast } from "sonner"
import { undoRun } from "@/api/organize"
import { t } from "@/i18n"
import { errorMessage } from "@/lib/errors"

/** Тост об итоге с «Отменить»: откат прогона по журналу, если тот записан. */
export function toastWithUndo(message: string, journal: string | null): void {
  toast.success(message, {
    action: journal
      ? {
          label: t("Отменить"),
          onClick: () => {
            undoRun(journal).then(
              () => toast.success(t("Отменено: файлы вернулись на прежние места")),
              (error: unknown) => toast.error(errorMessage(error, t("Не удалось отменить"))),
            )
          },
        }
      : undefined,
  })
}
