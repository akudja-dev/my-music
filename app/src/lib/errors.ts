/** Текст ошибки для тоста и подписи: раньше эта строка жила копиями в двух десятках файлов. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}
