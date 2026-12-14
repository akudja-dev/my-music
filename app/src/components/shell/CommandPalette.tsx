import { Braces, CircleHelp, FolderSearch, History, Inbox, KeyRound, PanelLeft, Wrench } from "lucide-react"
import { useSidebarToggle } from "@/app/appearance"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { NAV_ITEMS, SETTINGS_ITEM } from "./Sidebar"

/** Палитра команд (Ctrl+K): разделы и быстрые действия. Следующие планы добавляют свои группы. */
export function CommandPalette() {
  const t = useT()
  const open = useNavigation((state) => state.paletteOpen)
  const setOpen = useNavigation((state) => state.setPaletteOpen)
  const navigate = useNavigation((state) => state.navigate)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  const toggleSidebar = useSidebarToggle()

  const run = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  const sidebarLabel = collapsed ? t("Развернуть меню") : t("Свернуть меню")

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t("Палитра команд")}
      description={t("Переход по разделам и быстрые действия")}
    >
      <Command>
        <CommandInput placeholder={t("Раздел или команда...")} />
        <CommandList>
          <CommandEmpty>{t("Ничего не найдено")}</CommandEmpty>
          <CommandGroup heading={t("Разделы")}>
            {[...NAV_ITEMS, SETTINGS_ITEM].map(({ section, label, icon: Icon, shortcut }) => (
              <CommandItem key={section} value={t(label)} onSelect={run(() => navigate(section))}>
                <Icon strokeWidth={1.75} />
                {t(label)}
                <CommandShortcut>{shortcut}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading={t("Организация")}>
            <CommandItem value={t("Требует решения")} onSelect={run(() => navigate("organize", "decisions"))}>
              <CircleHelp strokeWidth={1.75} />
              {t("Требует решения")}
            </CommandItem>
            <CommandItem value={t("Входящие")} onSelect={run(() => navigate("organize", "inbox"))}>
              <Inbox strokeWidth={1.75} />
              {t("Входящие")}
            </CommandItem>
            <CommandItem value={t("Разобрать папку")} onSelect={run(() => navigate("organize", "runs"))}>
              <FolderSearch strokeWidth={1.75} />
              {t("Разобрать папку")}
            </CommandItem>
            <CommandItem value={t("Журнал организации")} onSelect={run(() => navigate("organize", "journal"))}>
              <History strokeWidth={1.75} />
              {t("Журнал организации")}
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading={t("Настройки")}>
            <CommandItem value={t("Шаблоны путей")} onSelect={run(() => navigate("settings", "library"))}>
              <Braces strokeWidth={1.75} />
              {t("Шаблоны путей")}
            </CommandItem>
            <CommandItem value={t("Ключи API")} onSelect={run(() => navigate("settings", "keys"))}>
              <KeyRound strokeWidth={1.75} />
              {t("Ключи API")}
            </CommandItem>
            <CommandItem value={t("Инструменты и yt-dlp")} onSelect={run(() => navigate("settings", "tools"))}>
              <Wrench strokeWidth={1.75} />
              {t("Инструменты и yt-dlp")}
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading={t("Оформление")}>
            <CommandItem value={sidebarLabel} onSelect={run(toggleSidebar)}>
              <PanelLeft strokeWidth={1.75} />
              {sidebarLabel}
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
