import { useId } from "react"

/** Знак приложения: фиолетово-индиговый квадрат, белая пластинка, стрелка вниз. */
export function AppMark({ className }: { className?: string }) {
  const gradient = `mark-${useId().replace(/[^a-zA-Z0-9-]/g, "")}`
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradient} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a78bfa" />
          <stop offset="0.55" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${gradient})`} />
      <circle cx="32" cy="32" r="20" fill="#ffffff" />
      <circle cx="32" cy="32" r="15.5" fill="none" stroke="#6d28d9" strokeOpacity="0.14" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="10.5" fill="none" stroke="#6d28d9" strokeOpacity="0.14" strokeWidth="1.5" />
      <path
        d="M32 21.5v19M24.5 33.5 32 41l7.5-7.5"
        fill="none"
        stroke="#5b21b6"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
