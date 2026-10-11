import { useId, useState } from "react"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

interface CommitInputProps {
  value: string
  /** Подпись для экранных дикторов; видимое название стоит в строке настройки. */
  label: string
  placeholder?: string
  type?: "text" | "email"
  className?: string
  /** Текст ошибки или null. Проверяется уже обрезанный текст, пустой тоже. */
  validate?: (text: string) => string | null
  onCommit: (text: string) => Promise<boolean>
}

/** Поле настройки: сохраняется по Enter или при уходе фокуса, Esc возвращает сохранённое значение. */
export function CommitInput({ value, label, placeholder, type = "text", className, validate, onCommit }: CommitInputProps) {
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const errorId = useId()
  // Значение сменилось снаружи (сохранили, пришло событие): черновик идёт за ним.
  if (seen !== value) {
    setSeen(value)
    setDraft(value)
    setError(null)
  }

  const commit = () => {
    const text = draft.trim()
    if (text === value) {
      setError(null)
      return
    }
    const problem = validate?.(text) ?? null
    setError(problem)
    if (!problem) void onCommit(text)
  }

  return (
    <div className="grid grid-cols-1 justify-items-end gap-1">
      <Input
        type={type}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        value={draft}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault()
            commit()
          } else if (event.key === "Escape") {
            setDraft(value)
            setError(null)
          }
        }}
        className={cn("w-64", className)}
      />
      {error && (
        <p id={errorId} className="text-caption text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
