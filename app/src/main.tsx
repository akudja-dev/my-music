import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app/App"
import { installErrorLogging } from "./lib/logging"
import { installDesktopBehaviour } from "./lib/platform"
import "./index.css"

installErrorLogging()
installDesktopBehaviour()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
