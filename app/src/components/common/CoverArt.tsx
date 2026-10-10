import { Music } from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"

const RADIUS = { md: "rounded-md", lg: "rounded-lg", xl: "rounded-xl" } as const

interface CoverArtProps {
  src?: string | null
  alt?: string
  className?: string
  rounded?: keyof typeof RADIUS
}

/** Обложка с запасной иконкой: битая ссылка или её отсутствие не оставляют дыру. */
export function CoverArt({ src, alt = "", className, rounded = "md" }: CoverArtProps) {
  const [failed, setFailed] = useState<string | null>(null)
  const broken = !src || failed === src
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-muted", RADIUS[rounded], className)}>
      {broken ? (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <Music className="size-2/5 min-h-4 min-w-4" strokeWidth={1.75} aria-hidden="true" />
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          draggable={false}
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
          className="size-full object-cover"
        />
      )}
    </div>
  )
}
