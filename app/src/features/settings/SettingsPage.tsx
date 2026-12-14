import { ArrowDownToLine, FolderTree, Info, KeyRound, Library, type LucideIcon, Palette, Wrench } from "lucide-react"
import type { ComponentType } from "react"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { AboutSection } from "./AboutSection"
import { AppearanceSection } from "./AppearanceSection"
import { DownloadSection } from "./DownloadSection"
import { KeysSection } from "./KeysSection"
import { LibrarySection } from "./LibrarySection"
import { OrganizeSection } from "./OrganizeSection"
import { ToolsSection } from "./ToolsSection"

interface SectionEntry {
  /** Вкладка в tabs.settings: её же открывают действия из ошибок и разбор папки. */
  id: string
  label: string
  icon: LucideIcon
  component: ComponentType
}

const SECTIONS: readonly SectionEntry[] = [
  { id: "library", label: "Библиотека", icon: Library, component: LibrarySection },
  { id: "download", label: "Загрузка", icon: ArrowDownToLine, component: DownloadSection },
  { id: "organize", label: "Организация", icon: FolderTree, component: OrganizeSection },
  { id: "keys", label: "Ключи", icon: KeyRound, component: KeysSection },
  { id: "tools", label: "Инструменты", icon: Wrench, component: ToolsSection },
  { id: "appearance", label: "Оформление", icon: Palette, component: AppearanceSection },
  { id: "about", label: "О программе", icon: Info, component: AboutSection },
]

/** Настройки как в Параметрах Windows 11: разделы слева, строки с контролами справа. */
export function SettingsPage() {
  const t = useT()
  const tab = useNavigation((state) => state.tabs.settings)
  const setTab = useNavigation((state) => state.setTab)
  const current = SECTIONS.find((section) => section.id === tab) ?? SECTIONS[0]
  const Section = current.component

  return (
    <Page width="wide">
      <PageHeader
        title={t("Настройки")}
        description={t("Библиотека, загрузка, организация, ключи, инструменты и оформление.")}
      />
      <div className="grid grid-cols-[200px_minmax(0,1fr)] items-start gap-8">
        <nav aria-label={t("Разделы настроек")} className="sticky top-0 grid grid-cols-1 gap-0.5">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={id === current.id ? "page" : undefined}
              onClick={() => setTab("settings", id)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-left text-body transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                id === current.id
                  ? "bg-accent font-medium text-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              <Icon className="size-4.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {t(label)}
            </button>
          ))}
        </nav>
        <div key={current.id} className="grid min-w-0 animate-page-in grid-cols-1 gap-6">
          <h2 className="text-title font-semibold">{t(current.label)}</h2>
          <Section />
        </div>
      </div>
    </Page>
  )
}
