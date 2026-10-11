// Рендерит иконку приложения из SVG в PNG 1024 для `tauri icon`.
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { Resvg } from "@resvg/resvg-js"

const icons = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src-tauri", "icons")
const svg = readFileSync(path.join(icons, "app-icon.svg"), "utf8")
const png = new Resvg(svg, { fitTo: { mode: "width", value: 1024 } }).render().asPng()
writeFileSync(path.join(icons, "app-icon.png"), png)
console.log(`app-icon.png: ${png.length} байт`)
