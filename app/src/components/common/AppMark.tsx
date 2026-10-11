import markUrl from "@/assets/app-mark.svg"

/** Знак приложения: тот же рисунок, из которого собираются иконки (`pnpm icon`). */
export function AppMark({ className }: { className?: string }) {
  return <img src={markUrl} alt="" aria-hidden="true" draggable={false} className={className} />
}
