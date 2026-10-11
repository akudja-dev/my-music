import { useId } from "react"
import { useSettings } from "@/api/queries"
import { useChooseTheme } from "@/app/appearance"
import type { ThemeChoice } from "@/app/theme"
import { SettingRow } from "@/components/common/SettingRow"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useNavigation } from "@/stores/navigation"
import { TOGGLE } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/** Оформление: тема, акцентный цвет, свёрнутое меню. */
export function AppearanceSection() {
  const settings = useSettings().data
  const chooseTheme = useChooseTheme()
  const { save } = useSaveSettings()
  const collapsedId = useId()
  if (!settings) return <SectionSkeleton />
  const appearance = settings.appearance

  return (
    <SettingsGroup title="Оформление">
      <SettingRow title="Тема" description="Светлая, тёмная или как в Windows">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Тема"
          value={appearance.theme}
          onValueChange={(value) => {
            if (value) chooseTheme(value as ThemeChoice)
          }}
        >
          <ToggleGroupItem value="system" className={TOGGLE}>
            Как в системе
          </ToggleGroupItem>
          <ToggleGroupItem value="light" className={TOGGLE}>
            Светлая
          </ToggleGroupItem>
          <ToggleGroupItem value="dark" className={TOGGLE}>
            Тёмная
          </ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow title="Акцентный цвет" description="Фирменный фиолетовый или цвет акцента Windows">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Акцентный цвет"
          value={appearance.accent}
          onValueChange={(value) => {
            if (value) void save({ appearance: { accent: value as "brand" | "system" } })
          }}
        >
          <ToggleGroupItem value="brand" className={TOGGLE}>
            Фирменный
          </ToggleGroupItem>
          <ToggleGroupItem value="system" className={TOGGLE}>
            Как в Windows
          </ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow title="Свёрнутое меню" description="Слева остаются только значки разделов" htmlFor={collapsedId}>
        <Switch
          id={collapsedId}
          checked={appearance.sidebar_collapsed}
          onCheckedChange={(checked) => {
            useNavigation.getState().setSidebarCollapsed(checked)
            void save({ appearance: { sidebar_collapsed: checked } })
          }}
        />
      </SettingRow>
    </SettingsGroup>
  )
}
