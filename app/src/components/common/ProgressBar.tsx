import { cn } from "@/lib/utils"

export type ProgressTone = "primary" | "success" | "warning" | "destructive" | "muted"

const TONES: Record<ProgressTone, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  muted: "bg-muted-foreground/60",
}

interface ProgressBarProps {
  value: number
  tone?: ProgressTone
  label?: string
  className?: string
}

/** Тонкая полоса прогресса. Полоса сдвигается через transform, а не через ширину. */
export function ProgressBar({ value, tone = "primary", label, className }: ProgressBarProps) {
  const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      className={cn("h-(--progress-height) w-full overflow-hidden rounded-full bg-foreground/10", className)}
    >
      <div
        className={cn(
          "h-full w-full rounded-full transition-transform duration-300 ease-out motion-reduce:transition-none",
          TONES[tone],
        )}
        style={{ transform: `translateX(${(clamped - 1) * 100}%)` }}
      />
    </div>
  )
}
