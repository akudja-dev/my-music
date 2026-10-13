/**
 * Обёртки над Tauri. В браузере (разработка без оболочки, тесты) работают
 * запасные варианты, поэтому интерфейс можно проверять и без окна Tauri.
 */

import { invoke } from "@tauri-apps/api/core"
import { getCurrentWindow } from "@tauri-apps/api/window"
import { readText } from "@tauri-apps/plugin-clipboard-manager"
import { open } from "@tauri-apps/plugin-dialog"
import { isPermissionGranted, requestPermission, sendNotification } from "@tauri-apps/plugin-notification"

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
}

export interface PlatformInfo {
  /** За окном системный блюр (acrylic); без него интерфейс рисует свой фон. */
  blurred: boolean
}

/** Возможности окна. В браузере блюра нет. */
export async function platformInfo(): Promise<PlatformInfo> {
  if (!isTauri()) return { blurred: false }
  return invoke<PlatformInfo>("platform_info")
}

/** Акцент Windows в виде #rrggbb или null. */
export async function systemAccent(): Promise<string | null> {
  if (!isTauri()) return null
  return invoke<string | null>("system_accent")
}

/** Тема окна; null значит как в системе. */
export async function setWindowTheme(theme: "light" | "dark" | null): Promise<void> {
  if (!isTauri()) return
  await getCurrentWindow().setTheme(theme)
}

export async function openFolder(path: string): Promise<void> {
  if (isTauri()) await invoke("open_folder", { path })
}

export async function revealPath(path: string): Promise<void> {
  if (isTauri()) await invoke("reveal_path", { path })
}

export async function openUrl(url: string): Promise<void> {
  if (isTauri()) await invoke("open_url", { url })
  else window.open(url, "_blank", "noopener,noreferrer")
}

export async function openLogs(): Promise<void> {
  if (isTauri()) await invoke("open_logs")
}

export async function pickFolder(title: string, defaultPath?: string): Promise<string | null> {
  if (!isTauri()) return window.prompt(title, defaultPath ?? "")?.trim() || null
  const result = await open({ directory: true, multiple: false, title, defaultPath })
  return typeof result === "string" ? result : null
}

export interface FileFilter {
  name: string
  extensions: string[]
}

/** Выбор файла; в браузере без Tauri путь спрашивается текстом. */
export async function pickFile(title: string, filters: FileFilter[] = []): Promise<string | null> {
  if (!isTauri()) return window.prompt(title, "")?.trim() || null
  const result = await open({ directory: false, multiple: false, title, filters })
  return typeof result === "string" ? result : null
}

export async function readClipboardText(): Promise<string> {
  try {
    if (isTauri()) return (await readText()) ?? ""
    return await navigator.clipboard.readText()
  } catch {
    return ""
  }
}

/** Уведомление Windows, только когда окно не в фокусе: в фокусе хватает тоста. */
export async function notifyInBackground(title: string, body: string): Promise<void> {
  if (!isTauri() || document.hasFocus()) return
  let granted = await isPermissionGranted()
  if (!granted) granted = (await requestPermission()) === "granted"
  if (granted) sendNotification({ title, body })
}

/** Поведение настольного приложения: без контекстного меню WebView вне полей ввода. */
export function installDesktopBehaviour(): void {
  if (!isTauri() || !import.meta.env.PROD) return
  document.addEventListener("contextmenu", (event) => {
    const target = event.target
    const editable =
      target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea") !== null)
    if (!editable) event.preventDefault()
  })
}
