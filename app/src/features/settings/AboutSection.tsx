import { FolderOpen } from "lucide-react"
import { useHealth } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useT } from "@/i18n/useT"
import { isTauri, openLogs } from "@/lib/platform"
import { APP_VERSION } from "@/lib/version"
import { SettingsGroup } from "./SettingsGroup"

/** О программе: версии приложения и yt-dlp, папка логов. */
export function AboutSection() {
  const t = useT()
  const health = useHealth().data
  const desktop = isTauri()
  const ejs = health?.ytdlp.ejs_version

  return (
    <SettingsGroup>
      <SettingRow
        title="My Music"
        description={t("Загрузка музыки через yt-dlp и порядок в библиотеке через music-tidy")}
      >
        <span className="text-small tabular-nums">{t("версия {version}", { version: APP_VERSION })}</span>
      </SettingRow>
      <SettingRow
        title="yt-dlp"
        description={ejs ? `yt-dlp-ejs ${ejs}` : t("yt-dlp-ejs не найден")}
      >
        {health ? (
          <span className="font-mono text-small">{health.ytdlp.version ?? t("не найден")}</span>
        ) : (
          <Skeleton className="h-4 w-24" />
        )}
      </SettingRow>
      <SettingRow
        title={t("Логи")}
        description={
          desktop
            ? t("Журналы оболочки и сервиса пригодятся, если что-то пошло не так")
            : t("Папка логов открывается из приложения, в браузере она недоступна")
        }
      >
        <Button variant="outline" disabled={!desktop} onClick={() => void openLogs()}>
          <FolderOpen />
          {t("Открыть папку логов")}
        </Button>
      </SettingRow>
    </SettingsGroup>
  )
}
