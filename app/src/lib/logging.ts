import { error as logError, info as logToFile } from "@tauri-apps/plugin-log"
import { isTauri } from "./platform"

/** Ошибки интерфейса попадают в лог приложения рядом с логом оболочки. */
export function installErrorLogging(): void {
  if (!isTauri()) return
  window.addEventListener("error", (event) => {
    void logError(`[ui] ${event.message} (${event.filename}:${event.lineno})`)
  })
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason instanceof Error ? (event.reason.stack ?? event.reason.message) : String(event.reason)
    void logError(`[ui] необработанная ошибка: ${reason}`)
  })
}

export function logInfo(message: string): void {
  if (isTauri()) void logToFile(`[ui] ${message}`)
}

/** Ошибка компонента: в лог приложения, даже если окно осталось живым. */
export function logUiError(message: string): void {
  if (isTauri()) void logError(`[ui] ${message}`)
}
