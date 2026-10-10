import type { ComponentType } from "react"
import { DownloadPage } from "@/features/download/DownloadPage"
import { MiniPlayer } from "@/features/player/MiniPlayer"
import { OrganizePage } from "@/features/organize/OrganizePage"
import { QueuePage } from "@/features/queue/QueuePage"
import { SettingsPage } from "@/features/settings/SettingsPage"
import { type Section, useNavigation } from "@/stores/navigation"
import { CommandPalette } from "./CommandPalette"
import { ConnectionBanner } from "./ConnectionBanner"
import { Sidebar } from "./Sidebar"
import { TitleBar } from "./TitleBar"

const PAGES: Record<Section, ComponentType> = {
  download: DownloadPage,
  queue: QueuePage,
  organize: OrganizePage,
  settings: SettingsPage,
}

/** Окно: строка заголовка, боковое меню и контент на слое со скруглённым углом, как NavigationView. */
export function AppShell() {
  const section = useNavigation((state) => state.section)
  const Page = PAGES[section]
  return (
    <div className="flex h-full flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar footer={<MiniPlayer />} />
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-xl border-l border-t border-border bg-layer">
          <ConnectionBanner />
          <div key={section} className="min-h-0 flex-1 animate-page-in">
            <Page />
          </div>
        </main>
      </div>
      <CommandPalette />
    </div>
  )
}
