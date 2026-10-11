import { toast } from "sonner"
import { undoRun } from "@/api/organize"

/** Тост об итоге с «Отменить»: откат прогона по журналу, если тот записан. */
export function toastWithUndo(message: string, journal: string | null): void {
  toast.success(message, {
    action: journal
      ? {
          label: "Отменить",
          onClick: () => {
            undoRun(journal).then(
              () => toast.success("Отменено: файлы вернулись на прежние места"),
              (error: unknown) => toast.error(error instanceof Error ? error.message : "Не удалось отменить"),
            )
          },
        }
      : undefined,
  })
}
