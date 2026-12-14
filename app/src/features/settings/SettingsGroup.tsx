import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { useT } from "@/i18n/useT"

interface SettingsGroupProps {
  /** Без заголовка, когда группа в разделе одна: заголовок раздела уже над ней. */
  title?: string
  description?: ReactNode
  actions?: ReactNode
  children: ReactNode
}

/** Группа настроек: заголовок и карточка строк, разделённых линией, как в Параметрах Windows 11. */
export function SettingsGroup({ title, description, actions, children }: SettingsGroupProps) {
  return (
    <section aria-label={title} className="grid grid-cols-1 gap-2">
      {(title || description || actions) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-subtitle font-semibold">{title}</h3>}
            {description && <p className="mt-0.5 text-small text-muted-foreground">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="grid grid-cols-1 divide-y divide-border rounded-xl border border-border bg-card px-4 py-3">
        {children}
      </div>
    </section>
  )
}

/** Скелетон раздела: появляется, только если загрузка дольше 300 мс. */
export function SectionSkeleton() {
  const t = useT()
  const slow = useDelayedFlag(true, 300)
  if (!slow) return null
  return (
    <div aria-busy="true" aria-label={t("Загружаю настройки")} className="grid grid-cols-1 gap-3">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-32 rounded-xl" />
    </div>
  )
}
