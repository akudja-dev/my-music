import { SECRET_NAMES, useSecretsStatus } from "@/api/settings"
import { EnvImport } from "@/features/settings/EnvImport"
import { KeyField } from "@/features/settings/KeyField"
import { useT } from "@/i18n/useT"

/** Шаг «Ключи»: оба ключа необязательны, их можно взять из .env music-tidy. */
export function KeysStep() {
  const t = useT()
  const status = useSecretsStatus().data
  return (
    <>
      <p className="text-body">
        {t("Ключи бесплатные и необязательные. Last.fm даёт жанры, AcoustID опознаёт трек по звуку, когда тегов нет.")}
      </p>
      <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card px-4 py-3">
        {SECRET_NAMES.map((name) => (
          <KeyField key={name} name={name} isSet={status?.[name] ?? false} />
        ))}
        <EnvImport />
      </div>
    </>
  )
}
