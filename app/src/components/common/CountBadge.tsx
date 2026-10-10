import { cn } from "@/lib/utils"

/** Счётчик в меню и вкладках: больше 99 показывается как 99+. */
export function CountBadge({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 px-1.5 text-caption font-semibold tabular-nums text-primary",
        className,
      )}
    >
      {value > 99 ? "99+" : value}
    </span>
  )
}
