import { getCurrentWindow } from "@tauri-apps/api/window"
import { useEffect, useState } from "react"
import { isTauri } from "./platform"

/** Развёрнуто ли окно на весь экран. В браузере всегда false. */
export function useWindowMaximized(): boolean {
  const [maximized, setMaximized] = useState(false)

  useEffect(() => {
    if (!isTauri()) return
    const appWindow = getCurrentWindow()
    let disposed = false
    let unlisten: (() => void) | undefined
    const sync = () => {
      void appWindow.isMaximized().then((value) => {
        if (!disposed) setMaximized(value)
      })
    }
    sync()
    void appWindow.onResized(sync).then((stop) => {
      if (disposed) stop()
      else unlisten = stop
    })
    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  return maximized
}
