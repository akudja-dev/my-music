import { FileText, LoaderCircle, OctagonAlert, RotateCw } from "lucide-react"
import { useState } from "react"
import { type BackendState, restartBackend } from "@/api/backend"
import type { SocketStatus } from "@/api/events"
import { Button } from "@/components/ui/button"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { t } from "@/i18n"
import { useT } from "@/i18n/useT"
import { openLogs } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { useConnection } from "@/stores/connection"

export interface BannerView {
  tone: "info" | "warning" | "error"
  message: string
  actions: boolean
}

/** Что показать над контентом при проблемах со связью; null, если всё в порядке. */
export function bannerView(
  backend: BackendState,
  socket: SocketStatus,
  everConnected: boolean,
  slowStart: boolean,
): BannerView | null {
  switch (backend.state) {
    case "failed":
      return { tone: "error", message: t("Сервис не запускается: {message}", { message: backend.message }), actions: true }
    case "restarting":
      return { tone: "warning", message: t("Соединение потеряно, перезапускаю сервис..."), actions: false }
    case "starting":
      if (everConnected) return { tone: "warning", message: t("Перезапускаю сервис..."), actions: false }
      return slowStart ? { tone: "info", message: t("Запускаю сервис..."), actions: false } : null
    case "ready":
      return everConnected && socket !== "open"
        ? { tone: "warning", message: t("Соединение потеряно, переподключаюсь..."), actions: false }
        : null
  }
}

const TONES: Record<BannerView["tone"], string> = {
  info: "border-border bg-info/10",
  warning: "border-warning/30 bg-warning/12",
  error: "border-destructive/30 bg-destructive/12",
}

export function ConnectionBanner() {
  const t = useT()
  const backend = useConnection((state) => state.backend)
  const socket = useConnection((state) => state.socket)
  const everConnected = useConnection((state) => state.everConnected)
  const slowStart = useDelayedFlag(backend.state === "starting", 1500)
  const [restarting, setRestarting] = useState(false)
  const view = bannerView(backend, socket, everConnected, slowStart)
  if (!view) return null

  const restart = async () => {
    setRestarting(true)
    try {
      await restartBackend()
    } finally {
      setRestarting(false)
    }
  }

  const error = view.tone === "error"
  const Icon = error ? OctagonAlert : LoaderCircle
  return (
    <div
      role={error ? "alert" : "status"}
      className={cn("flex items-center gap-3 border-b px-5 py-2 text-small animate-rise-in", TONES[view.tone])}
    >
      <Icon
        className={cn(
          "size-4 shrink-0",
          error ? "text-destructive" : "animate-spin text-muted-foreground motion-reduce:animate-none",
        )}
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">{view.message}</span>
      {view.actions && (
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="outline" onClick={() => void openLogs()}>
            <FileText />
            {t("Открыть логи")}
          </Button>
          <Button size="sm" disabled={restarting} onClick={() => void restart()}>
            <RotateCw />
            {t("Перезапустить")}
          </Button>
        </div>
      )}
    </div>
  )
}
