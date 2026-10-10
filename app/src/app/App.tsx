import { ThemeProvider } from "./theme"

export function App() {
  return (
    <ThemeProvider>
      <div className="flex h-full items-center justify-center text-display font-semibold">My Music</div>
    </ThemeProvider>
  )
}
