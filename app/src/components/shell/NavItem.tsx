import type { LucideIcon } from "lucide-react"
import { CountBadge } from "@/components/common/CountBadge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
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

/** Пункт бокового меню в стиле NavigationView: полоска акцента у выбранного. */
export function NavItem({ label, icon: Icon, collapsed, onClick, active = false, badge = 0, shortcut }: NavItemProps) {
  const name = badge > 0 ? `${label}: ${badge}` : collapsed ? label : undefined
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={name}
      className={cn(
        "relative flex h-9 w-full shrink-0 items-center gap-3 rounded-md px-3 text-left text-body transition-colors duration-120",
        "text-foreground/80 hover:bg-accent hover:text-foreground",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active && "bg-accent font-medium text-foreground",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-primary transition-transform duration-180 ease-emphasized motion-reduce:transition-none",
          active ? "scale-y-100" : "scale-y-0",
        )}
      />
      <span className="relative flex shrink-0">
        <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        {collapsed && badge > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 size-2 rounded-full bg-primary" />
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
