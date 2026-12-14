interface ImportMetaEnv {
  /** Адрес бэкенда для работы в браузере без Tauri, например http://127.0.0.1:8765 */
  readonly VITE_BACKEND_URL?: string
  /** Токен того же бэкенда (запуск с --dev --token) */
  readonly VITE_BACKEND_TOKEN?: string
}

/** Версия из app/package.json, подставляется при сборке (vite.config.ts). */
declare const __APP_VERSION__: string
