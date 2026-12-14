import { CircleCheck, FolderOpen } from "lucide-react"
import { type SettingsPatch, useSettings } from "@/api/queries"
import { useSuggestions } from "@/api/settings"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { joinPath } from "@/features/organize/runLabels"
import { useSaveSettings } from "@/features/settings/useSaveSettings"
import { useT } from "@/i18n/useT"
import { pickFolder } from "@/lib/platform"

/** Шаг «Библиотека»: предложенная папка или своя; почта для MusicBrainz из music-tidy подхватывается заодно. */
export function LibraryStep() {
  const t = useT()
  const settings = useSettings().data
  const suggestions = useSuggestions().data
  const { save, pending } = useSaveSettings()
  const root = settings?.library.root ?? null

  const patchFor = (path: string): SettingsPatch => {
    const email = suggestions?.contact_email
    return email && !settings?.organize.contact_email
      ? { library: { root: path }, organize: { contact_email: email } }
      : { library: { root: path } }
  }

  const choose = async () => {
    const picked = await pickFolder(t("Папка библиотеки"), root ?? suggestions?.library_root ?? undefined)
    if (picked) void save(patchFor(picked))
  }

  return (
    <>
      <p className="text-body">
        {t(
          "В папке библиотеки музыка раскладывается по исполнителям и альбомам. Новые загрузки сначала попадают во «Входящие» внутри неё.",
        )}
      </p>
      <div className="rounded-xl border border-border bg-card p-4">
        {root ? (
          <div className="flex flex-wrap items-center gap-3">
            <CircleCheck className="size-5 shrink-0 text-success" strokeWidth={1.75} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t("Папка библиотеки выбрана")}</p>
              <p className="break-all font-mono text-caption text-muted-foreground">{root}</p>
              <p className="break-all text-caption text-muted-foreground">
                {t("Входящие: {path}", { path: joinPath(root, settings?.library.inbox_name ?? "_inbox") })}
              </p>
            </div>
            <Button variant="outline" disabled={pending} onClick={() => void choose()}>
              <FolderOpen />
              {t("Изменить...")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t("Предлагаю папку")}</p>
              {suggestions ? (
                <p className="break-all font-mono text-caption text-muted-foreground">{suggestions.library_root}</p>
              ) : (
                <Skeleton className="mt-1 h-4 w-56" />
              )}
            </div>
            <Button
              disabled={!suggestions || pending}
              onClick={() => {
                if (suggestions) void save(patchFor(suggestions.library_root))
              }}
            >
              {t("Использовать её")}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => void choose()}>
              <FolderOpen />
              {t("Другая папка...")}
            </Button>
          </div>
        )}
      </div>
    </>
  )
}
