import { useHotkeys } from "@/hooks/useHotkeys"
import { useNavigation } from "@/stores/navigation"

/** Ctrl+K палитра, Ctrl+1..3 разделы, Ctrl+, настройки. */
export function useGlobalHotkeys(): void {
  const navigate = useNavigation((state) => state.navigate)
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  useHotkeys({
    "mod+KeyK": () => setPaletteOpen(!useNavigation.getState().paletteOpen),
    "mod+Digit1": () => navigate("download"),
    "mod+Digit2": () => navigate("queue"),
    "mod+Digit3": () => navigate("organize"),
    "mod+Comma": () => navigate("settings"),
  })
}
