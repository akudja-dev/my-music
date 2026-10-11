import { useSettings } from "@/api/queries"
import { AppShell } from "@/components/shell/AppShell"
import { Onboarding } from "@/features/onboarding/Onboarding"

/** Пока первый запуск не пройден, вместо оболочки мастер; до ответа сервиса оболочка с баннером связи. */
export function Screens() {
  const settings = useSettings().data
  return settings && !settings.onboarded ? <Onboarding /> : <AppShell />
}
