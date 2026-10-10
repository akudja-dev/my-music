import { useCallback } from "react"
import { useUpdateSettings } from "@/api/queries"
import { useNavigation } from "@/stores/navigation"
import { type ThemeChoice, useTheme } from "./theme"

/** Тема меняется сразу и сохраняется в настройках бэкенда. */
export function useChooseTheme(): (theme: ThemeChoice) => void {
  const { setTheme } = useTheme()
  const { mutate } = useUpdateSettings()
  return useCallback(
    (theme: ThemeChoice) => {
      setTheme(theme)
      mutate({ appearance: { theme } })
    },
    [setTheme, mutate],
  )
}

/** Свернуть или развернуть боковое меню и запомнить выбор. */
export function useSidebarToggle(): () => void {
  const { mutate } = useUpdateSettings()
  return useCallback(() => {
    const next = !useNavigation.getState().sidebarCollapsed
    useNavigation.getState().setSidebarCollapsed(next)
    mutate({ appearance: { sidebar_collapsed: next } })
  }, [mutate])
}
