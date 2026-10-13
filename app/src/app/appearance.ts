import { useCallback } from "react"
import { useUpdateSettings } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"

/** Свернуть или развернуть боковое меню и запомнить выбор. */
export function useSidebarToggle(): () => void {
  const { mutate } = useUpdateSettings()
  return useCallback(() => {
    const next = !useNavigation.getState().sidebarCollapsed
    useNavigation.getState().setSidebarCollapsed(next)
    mutate({ appearance: { sidebar_collapsed: next } })
  }, [mutate])
}
