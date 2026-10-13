import { useEffect } from "react"
import { platformInfo } from "@/lib/platform"

/**
 * Фон окна: с системным блюром за окном заливка полупрозрачная (index.css
 * по data-blur), без него окно красит собственный фон.
 */
export function WindowBackdrop() {
  useEffect(() => {
    let cancelled = false
    void platformInfo().then((info) => {
      if (!cancelled) document.documentElement.dataset.blur = info.blurred ? "on" : "off"
    })
    return () => {
      cancelled = true
    }
  }, [])

  return null
}
