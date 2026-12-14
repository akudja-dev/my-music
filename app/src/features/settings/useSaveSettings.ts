import { useCallback } from "react"
import { toast } from "sonner"
import { type SettingsPatch, useUpdateSettings } from "@/api/queries"
import { t } from "@/i18n"
import { errorMessage } from "@/lib/errors"

/** Настройка сохраняется сразу, как в Параметрах Windows; ошибка бэкенда уходит в тост. */
export function useSaveSettings(): { save: (patch: SettingsPatch) => Promise<boolean>; pending: boolean } {
  const update = useUpdateSettings()
  const { mutateAsync } = update
  const save = useCallback(
    (patch: SettingsPatch) =>
      mutateAsync(patch).then(
        () => true,
        (error: unknown) => {
          toast.error(errorMessage(error, t("Не удалось сохранить настройку")))
          return false
        },
      ),
    [mutateAsync],
  )
  return { save, pending: update.isPending }
}
