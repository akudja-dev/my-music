import { getCurrentWindow } from "@tauri-apps/api/window"
import { useEffect, useState } from "react"
import { isTauri } from "@/lib/platform"
import { cn } from "@/lib/utils"

/** Глифы Segoe Fluent Icons; в Windows 10 те же коды у Segoe MDL2 Assets. */
const GLYPH = { minimize: "", maximize: "", restore: "", close: "" } as const

/** Кнопки окна в стиле Windows 11: 46x40, закрытие краснеет. Вне Tauri не рисуются. */
export function WindowControls() {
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

  if (!isTauri()) return null
  const appWindow = getCurrentWindow()
  return (
    <div className="flex h-full self-stretch">
      <ChromeButton label="Свернуть" glyph={GLYPH.minimize} onClick={() => void appWindow.minimize()} />
      <ChromeButton
        label={maximized ? "Восстановить" : "Развернуть"}
        glyph={maximized ? GLYPH.restore : GLYPH.maximize}
        onClick={() => void appWindow.toggleMaximize()}
      />
      <ChromeButton label="Закрыть" glyph={GLYPH.close} danger onClick={() => void appWindow.close()} />
    </div>
  )
}

interface ChromeButtonProps {
  label: string
  glyph: string
  danger?: boolean
  onClick: () => void
}

function ChromeButton({ label, glyph, danger = false, onClick }: ChromeButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      tabIndex={-1}
      onClick={onClick}
      className={cn(
        "flex h-full w-[46px] items-center justify-center font-chrome text-[10px] text-foreground/90 transition-colors duration-120",
        danger
          ? "hover:bg-[#c42b1c] hover:text-white active:bg-[#c42b1c]/90 active:text-white/80"
          : "hover:bg-foreground/6 active:bg-foreground/4",
      )}
    >
      {glyph}
    </button>
  )
}
