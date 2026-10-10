import type { LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

interface IconActionProps {
  label: string
  icon: LucideIcon
  onClick: () => void
  disabled?: boolean
}

/** Иконочная кнопка с подписью для экранных дикторов и подсказкой. */
export function IconAction({ label, icon: Icon, onClick, disabled = false }: IconActionProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon-sm" variant="ghost" aria-label={label} disabled={disabled} onClick={onClick}>
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
