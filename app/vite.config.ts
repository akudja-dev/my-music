import { readFileSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

const host = process.env.TAURI_DEV_HOST
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }

// Порт 1420 ждёт Tauri (devUrl), src-tauri не отслеживается.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "./src") } },
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  clearScreen: false,
  envPrefix: ["VITE_", "TAURI_ENV_"],
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: {
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
    // Бандл грузится с локального диска окна, а не по сети: полмегабайта не проблема.
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    clearMocks: true,
    restoreMocks: true,
    // Каждый воркер jsdom занимает сотни мегабайт: на загруженной машине их
    // число по ядрам упирается в лимит памяти, и воркеры падают при старте.
    maxWorkers: 4,
    // Тесты с userEvent ждут реальные таймеры между нажатиями: на медленном
    // раннере CI дефолтных 5 с не хватает, хотя локально тест проходит за секунду.
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
})
