import { QueryClientProvider } from "@tanstack/react-query"
import { queryClient } from "@/api/queries"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useLinkIntake } from "@/features/download/useLinkIntake"
import { PlayerHost } from "@/features/player/PlayerHost"
import { ThemeProvider } from "./theme"
import { ThemeSync } from "./ThemeSync"
import { WindowFrame } from "./WindowFrame"
import { Screens } from "./Screens"
import { useBackendConnection } from "./useBackendConnection"
import { useEventSync } from "./useEventSync"
import { useGlobalHotkeys } from "./useGlobalHotkeys"

function Runtime() {
  useBackendConnection()
  useEventSync()
  useGlobalHotkeys()
  useLinkIntake()
  return (
    <>
      <WindowFrame />
      <ThemeSync />
      <PlayerHost />
    </>
  )
}

export function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={400}>
          <Runtime />
          <Screens />
          <Toaster position="bottom-right" duration={4000} closeButton />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
