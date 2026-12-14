import { FolderOpen, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { useCollectionStatus, useRescanCollection } from "@/api/collection"
import type { Settings } from "@/api/types"
import { IconAction } from "@/components/common/IconAction"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { pickFolder } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { CommitInput } from "./CommitInput"
import { collectionPathError, collectionStatusText } from "./labels"
import { useSaveSettings } from "./useSaveSettings"

/** Медиатека: папка с музыкой пользователя, можно сетевую. Туда едет разобранное, по ней ищутся дубли. */
export function CollectionSetting({ library }: { library: Settings["library"] }) {
  const t = useT()
  const { save } = useSaveSettings()
  const collection = library.collection ?? ""
  const status = useCollectionStatus(Boolean(collection)).data
  const rescan = useRescanCollection()
  const line = collection && status ? collectionStatusText(status) : null

  const commit = async (text: string) => {
    const saved = await save({ library: { collection: text || null } })
    if (saved) toast.success(text ? t("Медиатека сохранена") : t("Медиатека отключена"))
    return saved
  }

  const choose = async () => {
    const picked = await pickFolder(t("Папка медиатеки"), collection || undefined)
    if (picked) await commit(picked)
  }

  return (
    <SettingRow
      title={t("Медиатека")}
      description={
        <>
          {collection
            ? t("Разобранные треки едут сюда, в папку исполнителя, если она уже есть. Перед загрузкой треки сверяются с медиатекой.")
            : t("Где вы храните музыку, можно сетевую папку. Не задана: разобранное остаётся в папке библиотеки, дубли не ищутся.")}
          {line?.text && (
            <span className={cn("mt-1 block", line.tone === "warning" && "text-warning")}>{line.text}</span>
          )}
        </>
      }
    >
      <CommitInput
        label={t("Папка медиатеки")}
        value={collection}
        placeholder={t("\\\\сервер\\папка")}
        validate={collectionPathError}
        className="w-72 font-mono"
        onCommit={commit}
      />
      <Button variant="outline" aria-label={t("Выбрать папку медиатеки")} onClick={() => void choose()}>
        <FolderOpen />
        {t("Выбрать...")}
      </Button>
      {collection && (
        <IconAction
          label={t("Перечитать медиатеку")}
          icon={RefreshCw}
          disabled={rescan.isPending || status?.state === "scanning"}
          onClick={() => rescan.mutate()}
        />
      )}
    </SettingRow>
  )
}
