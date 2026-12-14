import { FolderOpen } from "lucide-react"
import { toast } from "sonner"
import { useSettings } from "@/api/queries"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { joinPath } from "@/features/organize/runLabels"
import { useT } from "@/i18n/useT"
import { pickFolder } from "@/lib/platform"
import { CollectionSetting } from "./CollectionSetting"
import { CommitInput } from "./CommitInput"
import { inboxNameError, templatesOf } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { TemplateEditor } from "./TemplateEditor"
import { useSaveSettings } from "./useSaveSettings"

/** Библиотека: папка, входящие, медиатека и шаблоны путей. */
export function LibrarySection() {
  const t = useT()
  const settings = useSettings().data
  const { save } = useSaveSettings()
  if (!settings) return <SectionSkeleton />
  const library = settings.library
  const templates = templatesOf(library)

  const choose = async () => {
    const picked = await pickFolder(t("Папка библиотеки"), library.root ?? undefined)
    if (picked && (await save({ library: { root: picked } }))) toast.success(t("Папка библиотеки сохранена"))
  }

  return (
    <>
      <SettingsGroup title={t("Папки")}>
        <SettingRow
          title={t("Папка библиотеки")}
          description={
            library.root ? (
              <span className="break-all font-mono text-caption">{library.root}</span>
            ) : (
              t("Не выбрана: загрузки ждут во входящих, а организация недоступна")
            )
          }
        >
          <Button variant="outline" onClick={() => void choose()}>
            <FolderOpen />
            {library.root ? t("Изменить...") : t("Выбрать...")}
          </Button>
        </SettingRow>
        <SettingRow
          title={t("Папка входящих")}
          description={
            library.root
              ? t("Новые загрузки ждут здесь: {path}", { path: joinPath(library.root, library.inbox_name) })
              : t("Новые загрузки ждут здесь, пока их не разберут")
          }
        >
          <CommitInput
            label={t("Папка входящих")}
            value={library.inbox_name}
            validate={inboxNameError}
            className="w-48"
            onCommit={(text) => save({ library: { inbox_name: text } })}
          />
        </SettingRow>
        <CollectionSetting library={library} />
      </SettingsGroup>
      {/* Сохранённые шаблоны сменились: редактор начинает с них заново. */}
      <TemplateEditor key={JSON.stringify(templates)} saved={templates} />
    </>
  )
}
