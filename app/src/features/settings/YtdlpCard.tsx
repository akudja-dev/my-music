import { ArrowDownToLine, LoaderCircle, RefreshCw, RotateCcw } from "lucide-react"
import { toast } from "sonner"
import { restartBackend } from "@/api/backend"
import { useSettings } from "@/api/queries"
import { type Tools, type UpdateCheck, useCheckYtdlp, useUpdateYtdlp } from "@/api/settings"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatRelative } from "@/lib/format"
import { isTauri } from "@/lib/platform"
import { type YtdlpUpdate, useToolsActivity } from "@/stores/toolsActivity"
import { TOGGLE } from "./labels"
import { SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

function message(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

/** Строка состояния обновлений: идёт, не удалось, ждёт перезапуска, итог проверки или время прошлой. */
function updateStatus(info: Tools["ytdlp"], activity: YtdlpUpdate | null, updating: boolean, result: UpdateCheck | null): string {
  if (updating) return "Скачиваю новую версию..."
  if (activity?.state === "error") return `Не удалось обновить: ${activity.message ?? "причина неизвестна"}`
  if (info.pending_restart) return "Новая версия установлена. Она заработает после перезапуска сервиса"
  if (result?.available) return `Доступна версия ${result.latest}`
  if (result) return "Установлена последняя версия"
  return info.last_check ? `Последняя проверка ${formatRelative(info.last_check)}` : "Обновления ещё не проверялись"
}

/** yt-dlp: версия, канал, проверка и обновление; новая версия работает после перезапуска сервиса. */
export function YtdlpCard({ tools }: { tools: Tools }) {
  const settings = useSettings().data
  const activity = useToolsActivity((state) => state.ytdlp)
  const check = useCheckYtdlp()
  const update = useUpdateYtdlp()
  const { save } = useSaveSettings()
  const info = tools.ytdlp
  const channel = settings?.tools.ytdlp_channel ?? info.channel
  const updating = activity?.state === "started" || update.isPending
  // Итог проверки верен, пока стоит та же версия, что была при проверке.
  const result = check.data && check.data.current === info.version ? check.data : null

  const runCheck = () => {
    check.mutateAsync().catch((error: unknown) => toast.error(message(error, "Не удалось проверить обновления")))
  }
  const runUpdate = () => {
    update.mutateAsync().catch((error: unknown) => toast.error(message(error, "Не удалось начать обновление")))
  }

  return (
    <SettingsGroup
      title="yt-dlp"
      description="Скачивает музыку с YouTube и сотен других сайтов. Обновляется отдельно от приложения: сайты меняются часто."
    >
      <SettingRow title="Версия" description={info.ejs_version ? `yt-dlp-ejs ${info.ejs_version}` : "yt-dlp-ejs не найден"}>
        <span className="font-mono text-small">{info.version ?? "не найден"}</span>
      </SettingRow>
      <SettingRow title="Канал обновлений" description="Nightly получает исправления раньше, stable надёжнее">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Канал обновлений"
          value={channel}
          onValueChange={(value) => {
            if (value) void save({ tools: { ytdlp_channel: value as "stable" | "nightly" } })
          }}
        >
          <ToggleGroupItem value="stable" className={TOGGLE}>
            Stable
          </ToggleGroupItem>
          <ToggleGroupItem value="nightly" className={TOGGLE}>
            Nightly
          </ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow title="Обновления" description={updateStatus(info, activity, updating, result)}>
        {info.pending_restart ? (
          isTauri() && (
            <Button onClick={() => void restartBackend()}>
              <RotateCcw />
              Перезапустить сервис
            </Button>
          )
        ) : result?.available ? (
          <Button disabled={updating} onClick={runUpdate}>
            {updating ? <LoaderCircle className="animate-spin" /> : <ArrowDownToLine />}
            Обновить до {result.latest}
          </Button>
        ) : (
          <Button variant="outline" disabled={check.isPending || updating} onClick={runCheck}>
            {check.isPending ? <LoaderCircle className="animate-spin" /> : <RefreshCw />}
            Проверить обновления
          </Button>
        )}
      </SettingRow>
    </SettingsGroup>
  )
}
