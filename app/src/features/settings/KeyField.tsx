import { CircleCheck, CircleMinus, Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { type KeyState, type SecretName, useSaveSecrets } from "@/api/settings"
import { IconAction } from "@/components/common/IconAction"
import { StatusBadge } from "@/components/common/StatusBadge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useT } from "@/i18n/useT"
import { openUrl } from "@/lib/platform"
import { SECRET_LABELS, SECRET_LINKS, SECRET_PURPOSES, keyStateView } from "./labels"
import { errorMessage } from "@/lib/errors"

interface KeyFieldProps {
  name: SecretName
  isSet: boolean
  /** Итог проверки, если она была после последнего изменения ключей. */
  state?: KeyState
  onSaved?: () => void
}

/** Ключ API: задан или нет, поле для нового значения, удаление. Значение ключа не показывается нигде. */
export function KeyField({ name, isSet, state, onSaved }: KeyFieldProps) {
  const t = useT()
  const [value, setValue] = useState("")
  const saveSecrets = useSaveSecrets()
  const id = useId()
  const label = SECRET_LABELS[name]
  const view = state ? keyStateView(state) : null

  const submit = (next: string | null) => {
    saveSecrets.mutateAsync({ [name]: next }).then(
      () => {
        setValue("")
        onSaved?.()
        toast.success(next ? t("{label} сохранён", { label }) : t("{label} удалён", { label }))
      },
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось сохранить ключ"))),
    )
  }

  return (
    <div className="grid grid-cols-1 gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <label htmlFor={id} className="block text-body font-medium">
            {label}
          </label>
          <p className="mt-0.5 text-small text-muted-foreground">{SECRET_PURPOSES[name]}</p>
        </div>
        <div className="flex items-center gap-2">
          {view ? (
            <StatusBadge tone={view.tone} icon={view.icon}>
              {view.label}
            </StatusBadge>
          ) : (
            <StatusBadge tone={isSet ? "success" : "muted"} icon={isSet ? CircleCheck : CircleMinus}>
              {isSet ? t("Задан") : t("Не задан")}
            </StatusBadge>
          )}
          <Button variant="link" size="sm" onClick={() => void openUrl(SECRET_LINKS[name])}>
            {t("Получить ключ")}
          </Button>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <form
          aria-label={t("Новое значение {label}", { label })}
          className="flex flex-1 items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            const next = value.trim()
            if (next) submit(next)
          }}
        >
          <Input
            id={id}
            type="password"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={isSet ? t("Новый ключ заменит сохранённый") : t("Вставьте ключ")}
            autoComplete="off"
            spellCheck={false}
            className="flex-1 font-mono"
          />
          <Button type="submit" variant="outline" disabled={!value.trim() || saveSecrets.isPending}>
            {t("Сохранить")}
          </Button>
        </form>
        {isSet && (
          <IconAction label={t("Удалить {label}", { label })} icon={Trash2} disabled={saveSecrets.isPending} onClick={() => submit(null)} />
        )}
      </div>
    </div>
  )
}
