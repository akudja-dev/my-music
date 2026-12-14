import { FileUp } from "lucide-react"
import { toast } from "sonner"
import { useEnvCandidate, useImportEnv } from "@/api/settings"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { pickFile } from "@/lib/platform"
import { errorMessage } from "@/lib/errors"

/** Ключи из файла .env: бэкенд сам находит файл music-tidy, или его можно выбрать. */
export function EnvImport({ onImported }: { onImported?: () => void }) {
  const t = useT()
  const candidate = useEnvCandidate().data?.path ?? null
  const importEnv = useImportEnv()

  const run = (path: string | null) => {
    importEnv.mutateAsync(path).then(
      (result) => {
        onImported?.()
        toast.success(
          result.imported.length
            ? t("Импортировано ключей: {count}", { count: result.imported.length })
            : t("В файле нет ключей Last.fm и AcoustID"),
        )
      },
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось импортировать ключи"))),
    )
  }

  const choose = async () => {
    const picked = await pickFile(t("Файл .env"), [
      { name: t("Файл .env"), extensions: ["env"] },
      { name: t("Все файлы"), extensions: ["*"] },
    ])
    if (picked) run(picked)
  }

  return (
    <SettingRow
      title={t("Импорт из .env")}
      description={
        candidate ? (
          <>
            {t("Найден файл")} <span className="break-all font-mono text-caption">{candidate}</span>
          </>
        ) : (
          t("Файл .env с LASTFM_API_KEY и ACOUSTID_API_KEY, например от music-tidy")
        )
      }
    >
      {candidate && (
        <Button variant="outline" disabled={importEnv.isPending} onClick={() => run(candidate)}>
          <FileUp />
          {t("Импортировать")}
        </Button>
      )}
      <Button variant="ghost" disabled={importEnv.isPending} onClick={() => void choose()}>
        {t("Выбрать файл...")}
      </Button>
    </SettingRow>
  )
}
