import { useEffect } from "react"
import { isEditableTarget } from "@/hooks/useHotkeys"
import { readClipboardText } from "@/lib/platform"
import { extractUrls } from "@/lib/url"
import { useNavigation } from "@/stores/navigation"
import { useDownload } from "./store"

function open(urls: string[]): boolean {
  if (!urls.length) return false
  useNavigation.getState().navigate("download")
  useDownload.getState().openUrls(urls)
  return true
}

/**
 * Ссылки, пришедшие не через поле: Ctrl+V вне полей ввода, перетаскивание в
 * окно, подсказка о ссылке в буфере при фокусе окна. Работает в любом разделе
 * и открывает «Загрузку».
 */
export function useLinkIntake(): void {
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (isEditableTarget(event.target)) return
      if (open(extractUrls(event.clipboardData?.getData("text") ?? ""))) event.preventDefault()
    }
    const onDragOver = (event: DragEvent) => {
      const types = Array.from(event.dataTransfer?.types ?? [])
      if (types.includes("text/uri-list") || types.includes("text/plain")) event.preventDefault()
    }
    const onDrop = (event: DragEvent) => {
      const data = event.dataTransfer
      if (!data) return
      const uriList = data.getData("text/uri-list")
      if (!uriList && isEditableTarget(event.target)) return
      if (open(extractUrls(uriList || data.getData("text/plain")))) event.preventDefault()
    }
    const onFocus = () => {
      void readClipboardText().then((text) => useDownload.getState().offerClipboard(extractUrls(text)[0] ?? null))
    }
    window.addEventListener("paste", onPaste)
    window.addEventListener("dragover", onDragOver)
    window.addEventListener("drop", onDrop)
    window.addEventListener("focus", onFocus)
    onFocus()
    return () => {
      window.removeEventListener("paste", onPaste)
      window.removeEventListener("dragover", onDragOver)
      window.removeEventListener("drop", onDrop)
      window.removeEventListener("focus", onFocus)
    }
  }, [])
}
