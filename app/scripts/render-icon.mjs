// Рендерит иконку приложения из SVG в PNG 1024 для `tauri icon`.
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { Resvg } from "@resvg/resvg-js"

// Источник один на всё: знак в интерфейсе (AppMark) и иконки берут src/assets/app-mark.svg.
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const icons = path.join(app, "src-tauri", "icons")
const svg = readFileSync(path.join(app, "src", "assets", "app-mark.svg"), "utf8")
const png = new Resvg(svg, { fitTo: { mode: "width", value: 1024 } }).render().asPng()
writeFileSync(path.join(icons, "app-icon.png"), png)
console.log(`app-icon.png: ${png.length} байт`)
