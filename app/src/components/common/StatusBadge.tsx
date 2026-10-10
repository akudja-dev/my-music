import type { LucideIcon } from "lucide-react"
import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export type StatusTone = "success" | "warning" | "destructive" | "info" | "muted" | "primary"

const TONES: Record<StatusTone, string> = {
  success: "bg-success/12 text-success",
  warning: "bg-warning/14 text-warning",
  destructive: "bg-destructive/12 text-destructive",
  info: "bg-info/12 text-info",
  muted: "bg-muted text-muted-foreground",
  primary: "bg-primary/12 text-primary",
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
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption font-medium",
        TONES[tone],
        className,
      )}
    >
      <Icon
        className={cn("size-3.5", spin && "animate-spin motion-reduce:animate-none")}
        strokeWidth={2}
        aria-hidden="true"
      />
      {children}
    </span>
  )
}
