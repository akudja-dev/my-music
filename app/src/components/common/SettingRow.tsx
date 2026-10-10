import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface SettingRowProps {
  title: string
  description?: ReactNode
  htmlFor?: string
  children: ReactNode
  className?: string
}

/** Строка настройки как в Параметрах Windows 11: название и пояснение слева, контрол справа. */
export function SettingRow({ title, description, htmlFor, children, className }: SettingRowProps) {
  return (
    <div className={cn("flex items-center justify-between gap-6 py-3 first:pt-0 last:pb-0", className)}>
      <div className="min-w-0">
        {htmlFor ? (
          <label htmlFor={htmlFor} className="block text-body font-medium">
            {title}
          </label>
        ) : (
          <p className="text-body font-medium">{title}</p>
        )}
        {description && <p className="mt-0.5 text-small text-muted-foreground">{description}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  )
}
