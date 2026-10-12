import { useLayoutEffect } from "react"
import { isTauri } from "@/lib/platform"
import { useWindowMaximized } from "@/lib/windowState"

/**
 * Рамка окна: Windows скругляет окна только на 8 px, поэтому углы 16 px рисует
 * сам интерфейс (index.css по data-shell). У развёрнутого окна углы прямые.
 */
export function WindowFrame() {
  const maximized = useWindowMaximized()

  useLayoutEffect(() => {
    if (!isTauri()) return
    const root = document.documentElement
    root.dataset.shell = "tauri"
    root.dataset.maximized = String(maximized)
  }, [maximized])

  return null
}
