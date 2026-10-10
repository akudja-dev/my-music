/** Цвета акцента: разбор hex, смешивание, контраст по WCAG. */

export interface Rgb {
  r: number
  g: number
  b: number
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

export function parseHex(value: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim())
  if (!match) return null
  const n = Number.parseInt(match[1], 16)
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

export function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("")}`
}

/** Смесь двух цветов: weight 0 даёт a, 1 даёт b. */
export function mix(a: Rgb, b: Rgb, weight: number): Rgb {
  return { r: a.r + (b.r - a.r) * weight, g: a.g + (b.g - a.g) * weight, b: a.b + (b.b - a.b) * weight }
}

function linear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance({ r, g, b }: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

/** Белый или чёрный текст: что контрастнее на этом фоне. */
export function readableOn(color: Rgb): "#ffffff" | "#000000" {
  return contrast(color, WHITE) >= contrast(color, BLACK) ? "#ffffff" : "#000000"
}

/**
 * Переменные CSS для системного акцента Windows. Как в Windows 11: в светлой
 * теме заливка чуть темнее акцента, в тёмной заметно светлее.
 */
export function systemAccentVars(hex: string): Record<string, string> | null {
  const base = parseHex(hex)
  if (!base) return null
  const light = mix(base, BLACK, 0.15)
  const dark = mix(base, WHITE, 0.4)
  return {
    "--accent-system": toHex(light),
    "--accent-system-foreground": readableOn(light),
    "--accent-system-dark": toHex(dark),
    "--accent-system-dark-foreground": readableOn(dark),
  }
}
