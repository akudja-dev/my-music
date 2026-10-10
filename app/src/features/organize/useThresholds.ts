import { useSettings } from "@/api/queries"
import { DEFAULT_THRESHOLDS, type Thresholds } from "./labels"

/** Пороги скора из настроек организации; пока настройки не пришли, значения по умолчанию. */
export function useThresholds(): Thresholds {
  const organize = useSettings().data?.organize
  return organize ? { autoAccept: organize.auto_accept, askBelow: organize.ask_below } : DEFAULT_THRESHOLDS
}
