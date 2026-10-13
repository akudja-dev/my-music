import { useId } from "react"
import { useSettings } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Switch } from "@/components/ui/switch"
import { useNavigation } from "@/stores/navigation"
import { AccentPicker } from "./AccentPicker"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/** Оформление: акцентный цвет и свёрнутое меню. Тема одна: тёмное Стекло. */
export function AppearanceSection() {
  const settings = useSettings().data
  const { save } = useSaveSettings()
  const collapsedId = useId()
  if (!settings) return <SectionSkeleton />
  const appearance = settings.appearance

  return (
    <SettingsGroup>
      <SettingRow
        title="Акцентный цвет"
        description="Выбранный раздел, вкладки и полосы прогресса. Кнопки остаются белыми."
      >
        <AccentPicker value={appearance.accent} onChange={(accent) => void save({ appearance: { accent } })} />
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
