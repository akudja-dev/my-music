import { cn } from "@/lib/utils"

/** Счётчик в меню и вкладках: больше 99 показывается как 99+. Цвет берёт у текста вокруг. */
export function CountBadge({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-current/15 px-1.5 text-caption font-semibold tabular-nums",
        className,
      )}
    >
      {value > 99 ? "99+" : value}
    </span>
  )
}
