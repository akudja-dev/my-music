import { useSettings } from "@/api/queries"
import { AppShell } from "@/components/shell/AppShell"
import { LanguageGate } from "@/features/onboarding/LanguageGate"
import { Onboarding } from "@/features/onboarding/Onboarding"
import { chosenLocale, useLocale } from "@/i18n/locale"

/** Пока язык не выбран, экран выбора; затем мастер первого запуска или оболочка. */
export function Screens() {
  useLocale()
  return chosenLocale() ? <Content /> : <LanguageGate />
}

/** До ответа сервиса оболочка с баннером связи: мастер включается только по данным настроек. */
function Content() {
  const settings = useSettings().data
  return settings && !settings.onboarded ? <Onboarding /> : <AppShell />
}
