import { FolderOpen } from "lucide-react"
import { useHealth } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isTauri, openLogs } from "@/lib/platform"
import { SettingsGroup } from "./SettingsGroup"

/** О программе: версии приложения и yt-dlp, папка логов. */
export function AboutSection() {
  const health = useHealth().data
  const desktop = isTauri()
  const ejs = health?.ytdlp.ejs_version

  return (
    <SettingsGroup title="О программе">
      <SettingRow title="My Music" description="Загрузка музыки через yt-dlp и порядок в библиотеке через music-tidy">
        {health ? (
          <span className="text-small tabular-nums">версия {health.version}</span>
        ) : (
          <Skeleton className="h-4 w-20" />
        )}
      </SettingRow>
      <SettingRow title="yt-dlp" description={ejs ? `yt-dlp-ejs ${ejs}` : "yt-dlp-ejs не найден"}>
        {health ? (
          <span className="font-mono text-small">{health.ytdlp.version ?? "не найден"}</span>
        ) : (
          <Skeleton className="h-4 w-24" />
        )}
      </SettingRow>
      <SettingRow
        title="Логи"
        description={
          desktop
            ? "Журналы оболочки и сервиса пригодятся, если что-то пошло не так"
            : "Папка логов открывается из приложения, в браузере она недоступна"
        }
      >
        <Button variant="outline" disabled={!desktop} onClick={() => void openLogs()}>
          <FolderOpen />
          Открыть папку логов
        </Button>
      </SettingRow>
    </SettingsGroup>
  )
}
