import type { LucideIcon } from "lucide-react"
import { CountBadge } from "@/components/common/CountBadge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useT } from "@/i18n/useT"
import { cn } from "@/lib/utils"

interface NavItemProps {
  label: string
  icon: LucideIcon
  collapsed: boolean
  onClick: () => void
  active?: boolean
  badge?: number
  shortcut?: string
}

/** Пункт бокового меню: выбранный залит основным цветом. */
export function NavItem({ label, icon: Icon, collapsed, onClick, active = false, badge = 0, shortcut }: NavItemProps) {
  const t = useT()
  const name = badge > 0 ? t("{label}: {badge}", { label, badge }) : collapsed ? label : undefined
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={name}
      className={cn(
        "relative flex h-9 w-full shrink-0 items-center gap-3 rounded-lg px-3 text-left text-body transition-colors duration-120",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active
          ? "bg-brand font-semibold text-brand-foreground"
          : "text-foreground/85 hover:bg-accent hover:text-foreground",
      )}
    >
      <span className="relative flex shrink-0">
        <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        {collapsed && badge > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 size-2 rounded-full bg-brand" />
        )}
      </span>
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
      {!collapsed && badge > 0 && <CountBadge value={badge} />}
    </button>
  )
  if (!collapsed) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">
        {label}
        {shortcut && <span className="ml-2 opacity-70">{shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  )
}
