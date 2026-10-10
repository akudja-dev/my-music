import { create } from "zustand"

export type Section = "download" | "queue" | "organize" | "settings"

interface NavigationState {
  section: Section
  /** Вкладка внутри раздела: очередь, организация и настройки помнят свою. */
  tabs: Partial<Record<Section, string>>
  sidebarCollapsed: boolean
  paletteOpen: boolean
  navigate: (section: Section, tab?: string) => void
  setTab: (section: Section, tab: string) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setPaletteOpen: (open: boolean) => void
}

export const useNavigation = create<NavigationState>()((set) => ({
  section: "download",
  tabs: {},
  sidebarCollapsed: false,
  paletteOpen: false,
  navigate: (section, tab) =>
    set((state) => ({ section, paletteOpen: false, tabs: tab ? { ...state.tabs, [section]: tab } : state.tabs })),
  setTab: (section, tab) => set((state) => ({ tabs: { ...state.tabs, [section]: tab } })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
}))
