import {
  ArrowDownToLine,
  FolderTree,
  ListMusic,
  type LucideIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
} from "lucide-react"
import type { ReactNode } from "react"
import { useActiveJobCount, useDecisionsCount } from "@/api/queries"
import { useSidebarToggle } from "@/app/appearance"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import { type Section, useNavigation } from "@/stores/navigation"
import { NavItem } from "./NavItem"

export interface NavEntry {
  section: Section
  label: string
  icon: LucideIcon
  shortcut: string
}

export const NAV_ITEMS: readonly NavEntry[] = [
  { section: "download", label: "Загрузка", icon: ArrowDownToLine, shortcut: "Ctrl+1" },
  { section: "queue", label: "Очередь", icon: ListMusic, shortcut: "Ctrl+2" },
  { section: "organize", label: "Организация", icon: FolderTree, shortcut: "Ctrl+3" },
]

export const SETTINGS_ITEM: NavEntry = { section: "settings", label: "Настройки", icon: Settings, shortcut: "Ctrl+," }

/** Боковое меню 232 px, свёрнутое 64 px. Внизу мини-плеер (план 3b), настройки, сворачивание. */
export function Sidebar({ footer }: { footer?: ReactNode }) {
  const t = useT()
  const section = useNavigation((state) => state.section)
  const navigate = useNavigation((state) => state.navigate)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  const toggle = useSidebarToggle()
  const activeJobs = useActiveJobCount().data ?? 0
  const decisions = useDecisionsCount().data ?? 0
  const badges: Partial<Record<Section, number>> = { queue: activeJobs, organize: decisions }

  const item = (entry: NavEntry) => (
    <NavItem
      key={entry.section}
      label={t(entry.label)}
      icon={entry.icon}
      shortcut={entry.shortcut}
      collapsed={collapsed}
      active={section === entry.section}
      badge={badges[entry.section] ?? 0}
      onClick={() => navigate(entry.section)}
    />
  )

  return (
    <nav
      aria-label={t("Разделы")}
      className={cn(
        "flex shrink-0 flex-col gap-0.5 overflow-hidden px-2 pb-2 pt-1 transition-[width] duration-180 ease-emphasized motion-reduce:transition-none",
        collapsed ? "w-(--sidebar-width-collapsed)" : "w-(--sidebar-width)",
      )}
    >
      {NAV_ITEMS.map(item)}
      <div className="min-h-4 flex-1" />
      {footer}
      {item(SETTINGS_ITEM)}
      <NavItem
        label={collapsed ? t("Развернуть меню") : t("Свернуть меню")}
        icon={collapsed ? PanelLeftOpen : PanelLeftClose}
        collapsed={collapsed}
        onClick={toggle}
      />
    </nav>
  )
}
