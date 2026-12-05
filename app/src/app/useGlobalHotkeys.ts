import { usePlayer } from "@/features/player/store"
import { useHotkeys } from "@/hooks/useHotkeys"
import { useNavigation } from "@/stores/navigation"

const INTERACTIVE =
  "button, a[href], input, textarea, select, summary, [role=button], [role=checkbox], [role=switch], [role=radio], [role=option], [role=tab], [role=menuitem], [role=slider], [contenteditable=true]"

/** Цель нажатия сама отвечает на пробел: кнопка, флажок, ползунок и так далее. */
export function isInteractiveTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE) !== null
}

/** Пробел прокручивает список, если фокус на самом прокручиваемом контейнере. */
export function isScrollableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const style = window.getComputedStyle(target)
  const scrolls = /(auto|scroll)/.test(style.overflowY)
  return scrolls && target.scrollHeight > target.clientHeight
}

/** Ctrl+K палитра, Ctrl+1..3 разделы, Ctrl+, настройки, пробел плей и пауза превью. */
export function useGlobalHotkeys(): void {
  const navigate = useNavigation((state) => state.navigate)
  const setPaletteOpen = useNavigation((state) => state.setPaletteOpen)
  useHotkeys({
    "mod+KeyK": () => setPaletteOpen(!useNavigation.getState().paletteOpen),
    "mod+Digit1": () => navigate("download"),
    "mod+Digit2": () => navigate("queue"),
    "mod+Digit3": () => navigate("organize"),
    "mod+Comma": () => navigate("settings"),
    Space: (event) => {
      const player = usePlayer.getState()
      if (!player.track || isInteractiveTarget(event.target) || isScrollableTarget(event.target)) return false
      player.toggle()
    },
  })
}
