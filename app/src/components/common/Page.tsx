import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

interface PageProps {
  children: ReactNode
  width?: "default" | "wide"
  className?: string
}

/** Прокручиваемая область экрана с полями и ограничением ширины. */
export function Page({ children, width = "default", className }: PageProps) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={cn("mx-auto w-full px-8 pb-12 pt-7", width === "wide" ? "max-w-6xl" : "max-w-4xl", className)}>
        {children}
      </div>
    </div>
  )
}
