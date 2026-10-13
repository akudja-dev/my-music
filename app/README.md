# My Music: интерфейс и оболочка

Tauri 2 + React 19 + TypeScript + Vite + Tailwind 4 + shadcn/ui. Python-бэкенд из `../backend` оболочка запускает сама.

## Разработка

```powershell
pnpm install
pnpm tauri dev
```

Оболочка берёт Python из `..\backend\.venv` (или из переменной `MYMUSIC_PYTHON`), выдаёт бэкенду токен, ждёт строку готовности с портом, держит процесс в Job Object (закрыли окно, бэкенд завершился) и перезапускает его при сбое, до трёх раз за минуту. Логи: `%LOCALAPPDATA%\MyMusic\logs`: `app.log` (оболочка и интерфейс) и `backend.log`.

### Интерфейс в браузере без Tauri

1. Бэкенд: `..\backend\.venv\Scripts\python.exe -m mymusic --dev --token devtoken --port 9765 --data-dir ..\.dev-data`
   (Windows резервирует диапазоны портов под WSL и Hyper-V; если порт занят, список виден в `netsh interface ipv4 show excludedportrange protocol=tcp`)
2. Файл `app\.env.development.local`:

   ```
   VITE_BACKEND_URL=http://127.0.0.1:9765
   VITE_BACKEND_TOKEN=devtoken
   ```

3. `pnpm dev` и http://localhost:1420

Кнопки окна, системный акцент и блюр за окном в браузере недоступны (фон там непрозрачный), остальное работает.

## Проверки

```powershell
pnpm test
pnpm build
pnpm lint
cd src-tauri; cargo test
```

## Сборка установщика

```powershell
..\scripts\build-runtime.ps1
pnpm tauri build
```

`build-runtime.ps1` скачивает официальный embeddable Python 3.13 и ставит в него бэкенд, music-tidy, yt-dlp и yt-dlp-ejs (`src-tauri\resources\runtime\python`). Релизная оболочка запускает бэкенд именно оттуда. Иконка: `pnpm icon` (SVG -> PNG 1024 -> `tauri icon`).

## Типы API

После изменения моделей бэкенда: `pnpm gen:api` (или `..\scripts\gen-api.ps1`). Файл `src/api/schema.d.ts` генерируется из OpenAPI и вручную не правится. События WebSocket описаны схемой `EventPayloads`.
