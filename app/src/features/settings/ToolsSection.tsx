import { useTools } from "@/api/settings"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { useT } from "@/i18n/useT"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { ToolRow } from "./ToolRow"
import { YtdlpCard } from "./YtdlpCard"

/** Инструменты: yt-dlp и внешние программы. */
export function ToolsSection() {
  const t = useT()
  const tools = useTools()
  if (tools.isPending) return <SectionSkeleton />
  if (tools.isError) return <ErrorNotice error={tools.error} onRetry={() => void tools.refetch()} />

  return (
    <>
      <YtdlpCard tools={tools.data} />
      <SettingsGroup title={t("Программы")} description={t("Нужны для загрузки и опознания. Приложение может поставить их само в свою папку.")}>
        {tools.data.tools.map((status) => (
          <ToolRow key={status.name} status={status} busy={tools.data.installing.includes(status.name)} />
        ))}
      </SettingsGroup>
    </>
  )
}
