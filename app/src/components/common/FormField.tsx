import { type ComponentProps, useId } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

type FormFieldProps = { label: string; hint?: string; className?: string } & Omit<
  ComponentProps<typeof Input>,
  "className" | "id"
>

/** Поле с подписью и подсказкой; подпись связана с полем для экранных дикторов. */
export function FormField({ label, hint, className, ...input }: FormFieldProps) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className={cn("grid grid-cols-1 gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-describedby={hintId} {...input} />
      {hint && (
        <p id={hintId} className="text-caption text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  )
}
