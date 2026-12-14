import { useId } from "react"
import { useSettings } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { LOCALE_NAMES, LOCALES, type Locale, setLocale, useLocale } from "@/i18n/locale"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { AccentPicker } from "./AccentPicker"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/** Оформление: язык, акцентный цвет и свёрнутое меню. Тема одна: тёмное Стекло. */
export function AppearanceSection() {
  const settings = useSettings().data
  const { save } = useSaveSettings()
  const t = useT()
  const locale = useLocale()
  const collapsedId = useId()
  if (!settings) return <SectionSkeleton />
  const appearance = settings.appearance

  return (
    <SettingsGroup>
      <SettingRow
        title={t("Язык")}
        description={t("Язык интерфейса. При первом запуске выбирается до начала работы.")}
      >
        <Select value={locale} onValueChange={(value) => setLocale(value as Locale)}>
          <SelectTrigger aria-label={t("Язык интерфейса")} className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map((item) => (
              <SelectItem key={item} value={item}>
                {LOCALE_NAMES[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
      <SettingRow
        title={t("Акцентный цвет")}
        description={t("Выбранный раздел, вкладки и полосы прогресса. Кнопки остаются белыми.")}
      >
        <AccentPicker value={appearance.accent} onChange={(accent) => void save({ appearance: { accent } })} />
      </SettingRow>
      <SettingRow
        title={t("Свёрнутое меню")}
        description={t("Слева остаются только значки разделов")}
        htmlFor={collapsedId}
      >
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
