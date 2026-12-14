import { Check } from "lucide-react"
import type { Settings } from "@/api/types"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/useT"

export type AccentChoice = Settings["appearance"]["accent"]

interface AccentOption {
  value: AccentChoice
  label: string
  /** Заливка кружка. Цвет акцента Windows заранее неизвестен: у него радужный кружок. */
  swatch: string
}

/**
 * Мягкие тона одной светлоты: держатся на стекле и не спорят с ним, а смена
 * акцента не меняет яркость интерфейса. Значения повторяют --brand в index.css.
 */
const OPTIONS: readonly AccentOption[] = [
  { value: "brand", label: "Розовый", swatch: "#f5b3cd" },
  { value: "sky", label: "Небесный", swatch: "#9fc8f5" },
  { value: "mint", label: "Мятный", swatch: "#8fe3c4" },
  { value: "lavender", label: "Лавандовый", swatch: "#c0aef2" },
  { value: "peach", label: "Персиковый", swatch: "#f5b795" },
  { value: "gold", label: "Золотистый", swatch: "#f0cf88" },
  {
    value: "system",
    label: "Как в Windows",
    swatch: "conic-gradient(from 210deg, #f5b3cd, #9fc8f5, #8fe3c4, #f0cf88, #f5b3cd)",
  },
]

interface AccentPickerProps {
  value: AccentChoice
  onChange: (accent: AccentChoice) => void
}

/** Акцентный цвет кружками: название выбранного стоит рядом, остальные в подсказках. */
export function AccentPicker({ value, onChange }: AccentPickerProps) {
  const t = useT()
  const selected = OPTIONS.find((option) => option.value === value)
  return (
    <>
      {selected && <span className="text-small text-muted-foreground">{t(selected.label)}</span>}
      <ToggleGroup
        type="single"
        spacing={2}
        aria-label={t("Акцентный цвет")}
        value={value}
        onValueChange={(next) => {
          if (next) onChange(next as AccentChoice)
        }}
      >
        {OPTIONS.map((option) => (
          <ToggleGroupItem
            key={option.value}
            value={option.value}
            aria-label={t(option.label)}
            title={t(option.label)}
            style={{ background: option.swatch }}
            className="size-7 min-w-7 rounded-full border-2 border-foreground/20 p-0 hover:border-foreground/60 data-[state=on]:border-foreground"
          >
            {option.value === value && (
              <Check className="size-3.5 text-primary-foreground" strokeWidth={3} aria-hidden="true" />
            )}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </>
  )
}
