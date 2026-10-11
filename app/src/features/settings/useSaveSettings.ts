import { useCallback } from "react"
import { toast } from "sonner"
import { type SettingsPatch, useUpdateSettings } from "@/api/queries"

/** Настройка сохраняется сразу, как в Параметрах Windows; ошибка бэкенда уходит в тост. */
export function useSaveSettings(): { save: (patch: SettingsPatch) => Promise<boolean>; pending: boolean } {
  const update = useUpdateSettings()
  const { mutateAsync } = update
  const save = useCallback(
    (patch: SettingsPatch) =>
      mutateAsync(patch).then(
        () => true,
        (error: unknown) => {
          toast.error(error instanceof Error ? error.message : "Не удалось сохранить настройку")
          return false
        },
      ),
    [mutateAsync],
  )
  return { save, pending: update.isPending }
}
