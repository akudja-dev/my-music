import { BadgeCheck, LoaderCircle } from "lucide-react"
import { toast } from "sonner"
import { SECRET_NAMES, useSecretsStatus, useVerifySecrets } from "@/api/settings"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { EnvImport } from "./EnvImport"
import { KeyField } from "./KeyField"
import { VERIFY_FIELDS } from "./labels"
import { SettingsGroup } from "./SettingsGroup"
import { errorMessage } from "@/lib/errors"

/** Ключи API: статус, новые значения, проверка, импорт из .env. */
export function KeysSection() {
  const t = useT()
  const status = useSecretsStatus().data
  const verify = useVerifySecrets()
  const states = verify.data
  const check = () => {
    verify.mutateAsync().catch((error: unknown) =>
      toast.error(errorMessage(error, t("Не удалось проверить ключи"))),
    )
  }

  return (
    <>
      <SettingsGroup
        title={t("Ключи API")}
        description={t("Бесплатные и необязательные. Хранятся в диспетчере учётных данных Windows, после сохранения значение не показывается.")}
        actions={
          <Button variant="outline" size="sm" disabled={verify.isPending} onClick={check}>
            {verify.isPending ? <LoaderCircle className="animate-spin" /> : <BadgeCheck />}
            {t("Проверить ключи")}
          </Button>
        }
      >
        {SECRET_NAMES.map((name) => (
          <KeyField
            key={name}
            name={name}
            isSet={status?.[name] ?? false}
            state={states?.[VERIFY_FIELDS[name]]}
            onSaved={() => verify.reset()}
          />
        ))}
      </SettingsGroup>
      <SettingsGroup title={t("Перенос ключей")}>
        <EnvImport onImported={() => verify.reset()} />
      </SettingsGroup>
    </>
  )
}
