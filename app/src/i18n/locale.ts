import { useSyncExternalStore } from "react"

/** Языки интерфейса. Русский остаётся языком по умолчанию, английский включается выбором. */
export type Locale = "ru" | "en"

export const LOCALES: readonly Locale[] = ["ru", "en"]

/** Названия языков на самих языках: их не переводят. */
export const LOCALE_NAMES: Record<Locale, string> = { ru: "Русский", en: "English" }

/** Подписи для выбора языка до того, как он выбран. */
export const LOCALE_HINTS: Record<Locale, string> = {
  ru: "Интерфейс на русском языке",
  en: "Interface in English",
}

const STORAGE_KEY = "mymusic.locale"

function readStored(): Locale | null {
  try {
    const value = globalThis.localStorage?.getItem(STORAGE_KEY)
    return value === "ru" || value === "en" ? value : null
  } catch {
    return null
  }
}

let chosen: Locale | null = readStored()
let active: Locale = chosen ?? "ru"
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

/** Выбран ли язык явно. Пока нет, при запуске показывается экран выбора. */
export function chosenLocale(): Locale | null {
  return chosen
}

export function getLocale(): Locale {
  return active
}

/** Запоминает язык: следующий запуск начнётся сразу с него. */
export function setLocale(locale: Locale): void {
  chosen = locale
  active = locale
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, locale)
  } catch {
    // Приватный режим или заблокированное хранилище: язык останется на этот запуск.
  }
  emit()
}

/** Сброс для тестов: язык по умолчанию и пустое хранилище. */
export function resetLocale(): void {
  chosen = null
  active = "ru"
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY)
  } catch {
    // Хранилища нет, сбрасывать нечего.
  }
  emit()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Текущий язык с подпиской на смену: перерисовывает компонент. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, getLocale)
}
