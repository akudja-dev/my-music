import { QueryClientProvider } from "@tanstack/react-query"
import { queryClient } from "@/api/queries"
import { ErrorBoundary } from "@/components/common/ErrorBoundary"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useLinkIntake } from "@/features/download/useLinkIntake"
import { PlayerHost } from "@/features/player/PlayerHost"
import { ThemeSync } from "./ThemeSync"
import { WindowBackdrop } from "./WindowBackdrop"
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
      <WindowBackdrop />
      <ThemeSync />
      <PlayerHost />
    </>
  )
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={400}>
        <Runtime />
        <ErrorBoundary>
          <Screens />
        </ErrorBoundary>
        <Toaster position="bottom-right" duration={4000} closeButton />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
