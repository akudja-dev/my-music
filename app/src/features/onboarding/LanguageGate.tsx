import { ArrowRight, Languages } from "lucide-react"
import { AppMark } from "@/components/common/AppMark"
import { TitleBar } from "@/components/shell/TitleBar"
import { LOCALE_HINTS, LOCALE_NAMES, LOCALES, setLocale, type Locale } from "@/i18n/locale"
import { cn } from "@/lib/utils"

/** Язык системы подсказывает, какой вариант предложить первым. */
function suggested(): Locale {
  const language = globalThis.navigator?.language ?? ""
  return language.toLowerCase().startsWith("ru") ? "ru" : "en"
}

/**
 * Выбор языка при первом запуске. Пока язык не выбран, экран показывается
 * каждый раз: интерфейс не начинается с чужого языка.
 */
export function LanguageGate() {
  const first = suggested()

  return (
    <div className="flex h-full flex-col">
      <TitleBar minimal />
      <main className="grid min-h-0 flex-1 grid-cols-1 place-items-center overflow-y-auto px-6 py-10">
        <section
          aria-labelledby="language-title"
          className="grid w-full max-w-lg grid-cols-1 gap-6 rounded-2xl border border-border bg-card/80 p-8 shadow-xl backdrop-blur"
        >
          <header className="grid grid-cols-1 gap-3">
            <AppMark className="size-11" />
            <div className="flex items-center gap-2 text-caption text-muted-foreground">
              <Languages className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Language · Язык</span>
            </div>
            <h1 id="language-title" className="text-display font-semibold tracking-tight">
              Choose your language
            </h1>
            <p className="text-body text-muted-foreground">
              Выберите язык интерфейса. Его можно сменить в настройках.
              <br />
              Pick the interface language. You can change it later in Settings.
            </p>
          </header>
          <div className="grid grid-cols-1 gap-2" role="group" aria-labelledby="language-title">
            {LOCALES.map((locale) => (
              <button
                key={locale}
                type="button"
                lang={locale}
                autoFocus={locale === first}
                onClick={() => setLocale(locale)}
                className={cn(
                  "group flex items-center justify-between gap-4 rounded-xl border border-border px-4 py-3 text-left transition-colors duration-120",
                  "hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  locale === first && "border-primary/40 bg-primary/5",
                )}
              >
                <span className="grid grid-cols-1 gap-0.5">
                  <span className="text-body font-medium">{LOCALE_NAMES[locale]}</span>
                  <span className="text-small text-muted-foreground">{LOCALE_HINTS[locale]}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-120 group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
