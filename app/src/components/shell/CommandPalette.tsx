import { Braces, CircleHelp, FolderSearch, History, Inbox, KeyRound, Monitor, Moon, PanelLeft, Sun, Wrench } from "lucide-react"
import { useChooseTheme, useSidebarToggle } from "@/app/appearance"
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
import { useNavigation } from "@/stores/navigation"
import { NAV_ITEMS, SETTINGS_ITEM } from "./Sidebar"

/** Палитра команд (Ctrl+K): разделы и быстрые действия. Следующие планы добавляют свои группы. */
export function CommandPalette() {
  const open = useNavigation((state) => state.paletteOpen)
  const setOpen = useNavigation((state) => state.setPaletteOpen)
  const navigate = useNavigation((state) => state.navigate)
  const collapsed = useNavigation((state) => state.sidebarCollapsed)
  const chooseTheme = useChooseTheme()
  const toggleSidebar = useSidebarToggle()

  const run = (action: () => void) => () => {
    setOpen(false)
    action()
  }
  const sidebarLabel = collapsed ? "Развернуть меню" : "Свернуть меню"

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Палитра команд"
      description="Переход по разделам и быстрые действия"
    >
      <Command>
        <CommandInput placeholder="Раздел или команда..." />
        <CommandList>
          <CommandEmpty>Ничего не найдено</CommandEmpty>
          <CommandGroup heading="Разделы">
            {[...NAV_ITEMS, SETTINGS_ITEM].map(({ section, label, icon: Icon, shortcut }) => (
              <CommandItem key={section} value={label} onSelect={run(() => navigate(section))}>
                <Icon strokeWidth={1.75} />
                {label}
                <CommandShortcut>{shortcut}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Организация">
            <CommandItem value="Требует решения" onSelect={run(() => navigate("organize", "decisions"))}>
              <CircleHelp strokeWidth={1.75} />
              Требует решения
            </CommandItem>
            <CommandItem value="Входящие" onSelect={run(() => navigate("organize", "inbox"))}>
              <Inbox strokeWidth={1.75} />
              Входящие
            </CommandItem>
            <CommandItem value="Разобрать папку" onSelect={run(() => navigate("organize", "runs"))}>
              <FolderSearch strokeWidth={1.75} />
              Разобрать папку
            </CommandItem>
            <CommandItem value="Журнал организации" onSelect={run(() => navigate("organize", "journal"))}>
              <History strokeWidth={1.75} />
              Журнал организации
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Настройки">
            <CommandItem value="Шаблоны путей" onSelect={run(() => navigate("settings", "library"))}>
              <Braces strokeWidth={1.75} />
              Шаблоны путей
            </CommandItem>
            <CommandItem value="Ключи API" onSelect={run(() => navigate("settings", "keys"))}>
              <KeyRound strokeWidth={1.75} />
              Ключи API
            </CommandItem>
            <CommandItem value="Инструменты и yt-dlp" onSelect={run(() => navigate("settings", "tools"))}>
              <Wrench strokeWidth={1.75} />
              Инструменты и yt-dlp
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Оформление">
            <CommandItem value="Тема как в системе" onSelect={run(() => chooseTheme("system"))}>
              <Monitor strokeWidth={1.75} />
              Тема как в системе
            </CommandItem>
            <CommandItem value="Светлая тема" onSelect={run(() => chooseTheme("light"))}>
              <Sun strokeWidth={1.75} />
              Светлая тема
            </CommandItem>
            <CommandItem value="Тёмная тема" onSelect={run(() => chooseTheme("dark"))}>
              <Moon strokeWidth={1.75} />
              Тёмная тема
            </CommandItem>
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
