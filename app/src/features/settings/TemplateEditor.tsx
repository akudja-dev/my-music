import { CircleAlert, TriangleAlert } from "lucide-react"
import { Fragment, useId, useRef, useState } from "react"
import { toast } from "sonner"
import { type TemplateName, type TemplateSet, useTemplatePreview } from "@/api/settings"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { prettyPath } from "@/features/organize/runLabels"
import { useDebouncedValue } from "@/hooks/useDebouncedValue"
import { useT } from "@/i18n/useT"
import { capitalize } from "@/lib/format"
import { cn } from "@/lib/utils"
import { DEFAULT_TEMPLATES, EXAMPLE_LABELS, TEMPLATE_FIELDS, TEMPLATE_ROWS, insertAt, sameTemplates } from "./labels"
import { SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/**
 * Шаблоны путей: поля с чипами подстановок и живой пример. Пример считает бэкенд
 * по правилам music-tidy, поэтому он совпадает с будущими путями. Сохраняется всё разом.
 */
export function TemplateEditor({ saved }: { saved: TemplateSet }) {
  const t = useT()
  const baseId = useId()
  const [draft, setDraft] = useState<TemplateSet>(saved)
  const [active, setActive] = useState<TemplateName>("album_dir")
  const inputs = useRef<Partial<Record<TemplateName, HTMLInputElement | null>>>({})
  const debounced = useDebouncedValue(draft, 300)
  const preview = useTemplatePreview(debounced)
  const { save, pending } = useSaveSettings()
  const dirty = !sameTemplates(draft, saved)
  const problems = preview.data?.problems ?? []
  const examples = preview.data?.examples ?? []
  // Проверка относится к черновику, только когда пауза ввода прошла и пришёл ответ на неё.
  const checked = sameTemplates(debounced, draft) && preview.isSuccess && !preview.isPlaceholderData
  const broken = problems.some((problem) => problem.level === "error")

  const edit = (name: TemplateName, value: string) => setDraft({ ...draft, [name]: value })

  const insert = (token: string) => {
    const input = inputs.current[active]
    const value = draft[active]
    const next = insertAt(value, token, input?.selectionStart ?? value.length, input?.selectionEnd ?? value.length)
    edit(active, next.text)
    // После перерисовки курсор встаёт сразу за вставленным полем.
    window.setTimeout(() => {
      input?.focus()
      input?.setSelectionRange(next.caret, next.caret)
    }, 0)
  }

  const submit = () => {
    void save({ library: draft }).then((ok) => {
      if (ok) toast.success(t("Шаблоны путей сохранены"))
    })
  }

  return (
    <SettingsGroup
      title={t("Шаблоны путей")}
      description={t("Как music-tidy называет папки и файлы. Поля в фигурных скобках заменяются тегами трека.")}
    >
      <div className="grid grid-cols-1 gap-3 pb-3">
        <div role="group" aria-label={t("Поля для шаблона")} className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-caption text-muted-foreground">{t("Вставить поле:")}</span>
          {TEMPLATE_FIELDS.map((field) => (
            <button
              key={field.token}
              type="button"
              title={field.label}
              aria-label={t("Вставить поле: {label}", { label: field.label })}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(field.token)}
              className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-caption transition-colors duration-120 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {field.token}
            </button>
          ))}
        </div>
        {TEMPLATE_ROWS.map((row) => {
          const id = `${baseId}-${row.name}`
          const own = problems.filter((problem) => problem.template === row.name)
          return (
            <div key={row.name} className="grid grid-cols-[180px_minmax(0,1fr)] items-start gap-3">
              <div className="pt-1.5">
                <Label htmlFor={id}>{row.label}</Label>
                <p className="text-caption text-muted-foreground">{row.hint}</p>
              </div>
              <div className="grid grid-cols-1 gap-1">
                <Input
                  id={id}
                  ref={(element) => {
                    inputs.current[row.name] = element
                  }}
                  value={draft[row.name]}
                  onFocus={() => setActive(row.name)}
                  onChange={(event) => edit(row.name, event.target.value)}
                  aria-invalid={own.some((problem) => problem.level === "error") ? true : undefined}
                  spellCheck={false}
                  autoComplete="off"
                  className="font-mono"
                />
                {own.map((problem) => (
                  <p
                    key={problem.message}
                    className={cn(
                      "flex items-center gap-1.5 text-caption",
                      problem.level === "error" ? "text-destructive" : "text-warning",
                    )}
                  >
                    {problem.level === "error" ? (
                      <CircleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <TriangleAlert className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    )}
                    {capitalize(problem.message)}
                  </p>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="grid grid-cols-1 gap-1.5 py-3">
        <p className="text-small font-medium">{t("Пример")}</p>
        <dl aria-label={t("Пример путей")} className="grid grid-cols-[180px_minmax(0,1fr)] gap-x-3 gap-y-1 text-small">
          {examples.map((example) => (
            <Fragment key={example.kind}>
              <dt className="text-muted-foreground">{EXAMPLE_LABELS[example.kind]}</dt>
              <dd className={cn("break-all font-mono text-caption", !example.path && "text-muted-foreground")}>
                {example.path ? prettyPath(example.path) : t("исправьте ошибку в шаблоне")}
              </dd>
            </Fragment>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 pt-3">
        <Button variant="ghost" disabled={sameTemplates(draft, DEFAULT_TEMPLATES)} onClick={() => setDraft(DEFAULT_TEMPLATES)}>
          {t("Стандартные")}
        </Button>
        <Button variant="outline" disabled={!dirty} onClick={() => setDraft(saved)}>
          {t("Отменить изменения")}
        </Button>
        <Button disabled={!dirty || pending || !checked || broken} onClick={submit}>
          {t("Сохранить шаблоны")}
        </Button>
      </div>
    </SettingsGroup>
  )
}
