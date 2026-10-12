import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type StatusTone = "success" | "warning" | "destructive" | "info" | "muted" | "primary"

/** Цвет несёт только иконка: чип нейтральный, текст читается на любом фоне. */
const TONES: Record<StatusTone, string> = {
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
  info: "text-info",
  muted: "text-muted-foreground",
  primary: "text-brand",
}

interface StatusBadgeProps {
  tone: StatusTone
  icon: LucideIcon
  children: ReactNode
  /** Идёт работа: иконка вращается (без вращения при reduced motion). */
  spin?: boolean
  className?: string
}

/** Статус иконкой и текстом, не только цветом. */
export function StatusBadge({ tone, icon: Icon, children, spin = false, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md bg-foreground/8 px-2.5 text-caption font-medium",
        className,
      )}
    >
      <Icon
        className={cn("size-3.5", TONES[tone], spin && "animate-spin motion-reduce:animate-none")}
        strokeWidth={2}
        aria-hidden="true"
      />
      {children}
    </span>
  )
}
