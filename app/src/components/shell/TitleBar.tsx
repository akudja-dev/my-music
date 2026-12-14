import { Search } from "lucide-react"
import { AppMark } from "@/components/common/AppMark"
import { Kbd } from "@/components/common/Kbd"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { ActivityIndicator } from "./ActivityIndicator"
import { WindowControls } from "./WindowControls"

/**
 * Строка заголовка 40 px: знак, палитра команд, загрузки, кнопки окна.
 * В мастере первого запуска (minimal) только знак и кнопки окна.
 * Пустые места с data-tauri-drag-region тянут окно, двойной клик разворачивает.
 */
export function TitleBar({ minimal = false }: { minimal?: boolean }) {
  const t = useT()
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  return (
    <header data-tauri-drag-region className="flex h-(--titlebar-height) shrink-0 select-none items-center">
      <div data-tauri-drag-region className="flex shrink-0 items-center gap-2.5 pl-4 pr-6">
        <AppMark className="pointer-events-none size-[18px]" />
        <span className="pointer-events-none text-small font-semibold tracking-tight text-foreground/90">My Music</span>
      </div>
      <div data-tauri-drag-region className="flex min-w-0 flex-1 justify-center px-4">
        {!minimal && (
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-7 w-full max-w-[420px] items-center gap-2 rounded-md border border-border bg-foreground/4 px-2.5 text-small text-muted-foreground transition-colors duration-120 hover:bg-foreground/7 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Search className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{t("Поиск и команды")}</span>
            <Kbd>Ctrl K</Kbd>
          </button>
        )}
      </div>
      <div className="flex h-full items-center gap-1">
        {!minimal && <ActivityIndicator />}
        <WindowControls />
      </div>
    </header>
  )
}
