import { useQueryClient } from "@tanstack/react-query"
import { CircleCheck, Download, LoaderCircle, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { keys } from "@/api/queries"
import { type ToolName, type ToolStatus, useInstallTool } from "@/api/settings"
import { ProgressBar } from "@/components/common/ProgressBar"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { errorMessage } from "@/lib/errors"
import { capitalize } from "@/lib/format"
import { pickFile } from "@/lib/platform"
import { installProgress, installing, useToolsActivity } from "@/stores/toolsActivity"
import { TOOL_PURPOSES, toolLabel, toolPathPatch, toolSource } from "./labels"
import { useSaveSettings } from "./useSaveSettings"

interface ToolRowProps {
  status: ToolStatus
  /** Бэкенд уже ставит эту программу (список installing из GET /tools). */
  busy: boolean
}

/** Программа: найдена ли, откуда и какая версия; установка с ходом, свой путь. */
export function ToolRow({ status, busy: busyOnServer }: ToolRowProps) {
  const t = useT()
  // Имя приходит из схемы: новый инструмент на бэкенде не должен дать undefined в подписи.
  const name = status.name as ToolName
  const event = useToolsActivity((state) => state.installs[status.name])
  const install = useInstallTool()
  const { save } = useSaveSettings()
  const client = useQueryClient()
  const label = toolLabel(status.name)
  const purpose = status.name in TOOL_PURPOSES ? TOOL_PURPOSES[name] : t("Внешняя программа для загрузок")
  const finished = event?.state === "done" || event?.state === "error"
  const busy = installing(event) || install.isPending || (busyOnServer && !finished)
  const progress = installProgress(event)
  const canInstall = status.installable && (!status.found || status.source === "tools")
  const meta = [
    name === "js_runtime" ? status.detail : null,
    status.version ? t("версия {version}", { version: status.version }) : null,
    toolSource(status.source),
    status.path,
  ]
    .filter(Boolean)
    .join(" · ")

  const runInstall = () => {
    install.mutateAsync(name).then(
      (result) => {
        if (!result.started) toast.info(t("{label} уже ставится", { label }))
      },
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось начать установку {label}", { label }))),
    )
  }

  const setPath = async (path: string | null) => {
    if (await save(toolPathPatch(name, path))) void client.invalidateQueries({ queryKey: keys.tools })
  }

  const choose = async () => {
    const picked = await pickFile(t("Где лежит {label}", { label }), [{ name: t("Программа"), extensions: ["exe"] }])
    if (picked) await setPath(picked)
  }

  return (
    <div role="group" aria-label={label} className="grid grid-cols-1 gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-body font-medium">{label}</p>
          <p className="mt-0.5 text-small text-muted-foreground">{purpose}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {status.found ? (
            <StatusBadge tone="success" icon={CircleCheck}>
              {t("Найден")}
            </StatusBadge>
          ) : (
            <StatusBadge tone="warning" icon={TriangleAlert}>
              {t("Не найден")}
            </StatusBadge>
          )}
          {canInstall && (
            <Button size="sm" variant={status.found ? "outline" : "default"} disabled={busy} onClick={runInstall}>
              {busy ? <LoaderCircle className="animate-spin" /> : <Download />}
              {status.found ? t("Переустановить") : t("Установить")}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => void choose()}>
            {t("Указать путь...")}
          </Button>
          {status.source === "settings" && (
            <Button size="sm" variant="ghost" onClick={() => void setPath(null)}>
              {t("Сбросить путь")}
            </Button>
          )}
        </div>
      </div>
      {status.found && meta && (
        <p className="truncate font-mono text-caption text-muted-foreground" title={status.path ?? undefined}>
          {meta}
        </p>
      )}
      {status.detail && name !== "js_runtime" && (
        <p className="flex items-center gap-1.5 text-caption text-warning">
          <TriangleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {capitalize(status.detail)}
        </p>
      )}
      {busy &&
        (progress === null ? (
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <LoaderCircle className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            {t("Скачиваю {label}...", { label })}
          </p>
        ) : (
          <ProgressBar value={progress} label={t("Установка {label}", { label })} />
        ))}
    </div>
  )
}
