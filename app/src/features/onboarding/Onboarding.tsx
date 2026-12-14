import { useState } from "react"
import { AppMark } from "@/components/common/AppMark"
import { TitleBar } from "@/components/shell/TitleBar"
import { Button } from "@/components/ui/button"
import { useSaveSettings } from "@/features/settings/useSaveSettings"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { KeysStep } from "./KeysStep"
import { LibraryStep } from "./LibraryStep"
import { ToolsStep } from "./ToolsStep"

const STEPS = [
  { title: "Библиотека", hint: "Где будет жить музыка", component: LibraryStep },
  { title: "Ключи", hint: "Жанры и опознание по звуку", component: KeysStep },
  { title: "Инструменты", hint: "Программы для загрузки", component: ToolsStep },
] as const

/** Мастер первого запуска: библиотека, ключи, инструменты. Любой шаг можно пропустить, всё есть в настройках. */
export function Onboarding() {
  const t = useT()
  const [step, setStep] = useState(0)
  const { save, pending } = useSaveSettings()
  const last = step === STEPS.length - 1
  const current = STEPS[step]
  const Step = current.component

  const finish = () => {
    // Палитра живёт в оболочке: вызванная в мастере, она не должна всплыть после него.
    useNavigation.getState().setPaletteOpen(false)
    void save({ onboarded: true })
  }
  const next = () => {
    if (last) finish()
    else setStep(step + 1)
  }

  return (
    <div className="flex h-full flex-col">
      <TitleBar minimal />
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-6 px-8 pt-10 pb-12">
          <header className="grid grid-cols-1 gap-2">
            <AppMark className="size-10" />
            <h1 className="text-display font-semibold tracking-tight">{t("Добро пожаловать в My Music")}</h1>
            <p className="text-body text-muted-foreground">
              {t("Три коротких шага. Любой можно пропустить и вернуться к нему в настройках.")}
            </p>
          </header>
          <ol aria-label={t("Шаги настройки")} className="grid grid-cols-3 gap-2">
            {STEPS.map((item, index) => (
              <li
                key={item.title}
                aria-current={index === step ? "step" : undefined}
                className={cn(
                  "grid grid-cols-1 gap-0.5 rounded-xl border px-3 py-2",
                  index === step ? "border-primary/50 bg-primary/5" : "border-border",
                )}
              >
                <span className="text-caption text-muted-foreground">{t("Шаг {step}", { step: index + 1 })}</span>
                <span className="font-medium">{t(item.title)}</span>
                <span className="text-caption text-muted-foreground">{t(item.hint)}</span>
              </li>
            ))}
          </ol>
          <section aria-label={t(current.title)} className="grid grid-cols-1 gap-4">
            <Step />
          </section>
          <footer className="flex flex-wrap items-center gap-2">
            {step > 0 && (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                {t("Назад")}
              </Button>
            )}
            <Button variant="ghost" className="ml-auto" disabled={pending} onClick={finish}>
              {t("Пропустить настройку")}
            </Button>
            <Button disabled={pending} onClick={next}>
              {last ? t("Начать работу") : t("Далее")}
            </Button>
          </footer>
        </div>
      </main>
    </div>
  )
}
