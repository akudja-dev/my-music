import { t } from "./index"
import { useLocale } from "./locale"

/**
 * Функция перевода с подпиской на язык: компонент перерисуется при смене.
 * Для модулей без React есть обычный `t` из `@/i18n`.
 */
export function useT(): typeof t {
  useLocale()
  return t
}
