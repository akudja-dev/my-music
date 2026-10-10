import { useEffect } from "react"
import { useSettings } from "@/api/queries"
import { systemAccentVars } from "@/lib/accent"
import { platformInfo, setWindowTheme, systemAccent } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { useTheme } from "./theme"

/** Оформление из настроек бэкенда: тема (и тема окна для Mica), акцент, свёрнутое меню. */
export function ThemeSync() {
  const { data: settings } = useSettings()
  const { setTheme } = useTheme()
  const theme = settings?.appearance.theme
  const accent = settings?.appearance.accent
  const collapsed = settings?.appearance.sidebar_collapsed

  useEffect(() => {
    if (!theme) return
    setTheme(theme)
    void setWindowTheme(theme === "system" ? null : theme)
  }, [theme, setTheme])

  useEffect(() => {
    if (collapsed !== undefined) useNavigation.getState().setSidebarCollapsed(collapsed)
  }, [collapsed])

  useEffect(() => {
    const root = document.documentElement
    if (accent !== "system") {
      delete root.dataset.accent
      return
    }
    let cancelled = false
    void systemAccent().then((hex) => {
      const vars = hex ? systemAccentVars(hex) : null
      if (cancelled || !vars) return
      for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
      root.dataset.accent = "system"
    })
    return () => {
      cancelled = true
    }
  }, [accent])

  useEffect(() => {
    void platformInfo().then((info) => {
      document.documentElement.dataset.mica = info.mica ? "on" : "off"
    })
  }, [])

  return null
}
