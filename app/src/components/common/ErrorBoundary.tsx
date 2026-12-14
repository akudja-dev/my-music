import { FileText, OctagonAlert, RotateCw } from "lucide-react"
import { Component, type ErrorInfo, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { t } from "@/i18n"
import { logUiError } from "@/lib/logging"
import { openLogs } from "@/lib/platform"

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Ошибка в одном экране не должна ронять всё окно в белый экран.
 * Показываем что случилось и два выхода: перезагрузить окно или открыть логи.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logUiError(`экран упал: ${error.message}\n${info.componentStack ?? ""}`)
  }

  private reset = (): void => {
    this.setState({ error: null })
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div role="alert" className="flex h-full flex-col items-center justify-center gap-4 px-6 py-14 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <OctagonAlert className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div>
          <p className="text-subtitle font-semibold">{t("Экран сломался")}</p>
          <p className="mt-1.5 max-w-md text-small text-muted-foreground">{error.message}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => window.location.reload()}>
            <RotateCw />
            {t("Перезагрузить окно")}
          </Button>
          <Button variant="outline" onClick={this.reset}>
            {t("Попробовать снова")}
          </Button>
          <Button variant="outline" onClick={() => void openLogs()}>
            <FileText />
            {t("Открыть логи")}
          </Button>
        </div>
      </div>
    )
  }
}
