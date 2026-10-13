import { useEffect } from "react"
import { useSettings } from "@/api/queries"
import { systemAccentVars } from "@/lib/accent"
import { setWindowTheme, systemAccent } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { APP_THEME } from "./theme"

/** Оформление из настроек бэкенда: акцент, свёрнутое меню. Тема одна: тёмная. */
export function ThemeSync() {
  const { data: settings } = useSettings()
  const accent = settings?.appearance.accent
  const collapsed = settings?.appearance.sidebar_collapsed

  useEffect(() => {
    // Кнопки окна и рамка Windows всегда тёмные, как интерфейс.
    void setWindowTheme(APP_THEME)
  }, [])

  useEffect(() => {
    if (collapsed !== undefined) useNavigation.getState().setSidebarCollapsed(collapsed)
  }, [collapsed])

  useEffect(() => {
    const root = document.documentElement
    // Фирменный цвет живёт в палитре: убрать атрибут и оставить розовый.
    if (!accent || accent === "brand") {
      delete root.dataset.accent
      return
    }
    if (accent !== "system") {
      root.dataset.accent = accent
      return
    }
    // Акцент Windows подставляется переменными: его нельзя знать заранее.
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

  return null
}
