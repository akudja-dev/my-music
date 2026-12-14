import { en } from "./en"
import { getLocale } from "./locale"

export { chosenLocale, getLocale, LOCALE_HINTS, LOCALE_NAMES, LOCALES, setLocale, useLocale, type Locale } from "./locale"

export type Vars = Record<string, string | number>

/** Подставляет значения в `{name}`. Незнакомые заполнители остаются как есть. */
export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole))
}

const warned = new Set<string>()

/**
 * Перевод строки интерфейса. Ключ - русский текст: он же запасной вариант,
 * поэтому непереведённая строка никогда не исчезает. Необязательный контекст
 * разделяет одинаковые русские слова с разным смыслом: «Загрузка» в меню и
 * «Загрузка» в статусе задания переводятся по-разному.
 */
export function t(text: string, vars?: Vars, context?: string): string {
  const key = context ? `${context}:${text}` : text
  const source = getLocale() === "en" ? (en[key] ?? en[text] ?? text) : text
  if (import.meta.env.DEV && getLocale() === "en" && !(key in en) && !warned.has(key)) {
    warned.add(key)
    console.warn(`[i18n] нет английского перевода: ${key}`)
  }
  return interpolate(source, vars)
}
