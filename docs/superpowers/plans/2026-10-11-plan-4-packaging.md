# План 4: упаковка в установщик Windows

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Установщик NSIS «My Music» для текущего пользователя: иконка приложения по спецификации, встроенный Python 3.13 с бэкендом, music-tidy, yt-dlp и yt-dlp-ejs в ресурсах Tauri, собранное приложение запускает бэкенд из своего рантайма без `backend\.venv`.

**Architecture:** `app/src-tauri/icons/app-icon.svg` повторяет знак `AppMark`; `app/scripts/render-icon.mjs` рендерит PNG 1024 через `@resvg/resvg-js`, `tauri icon` делает наборы размеров и `.ico`. `scripts/build-runtime.ps1` скачивает официальный `python-3.13.x-embed-amd64.zip`, включает `Lib\site-packages` и `import site` в `python313._pth`, ставит бэкенд и music-tidy с зависимостями через `pip install --target` хостового Python той же версии и проверяет, что рантайм отдаёт схему API. `tauri.conf.json` кладёт `resources/runtime/` в ресурсы как `runtime/`, где его уже ищет `LaunchConfig::detect` в релизе.

**Tech Stack:** PowerShell 7, Python 3.13 embeddable (python.org), pip, Node 22 + `@resvg/resvg-js`, Tauri 2 CLI (`tauri icon`, `tauri build`, NSIS).

**Spec:** `docs/superpowers/specs/2026-10-10-my-music-design.md`: раздел 1 («Где лежат данные»), раздел 5 («Иконка приложения»), раздел 6 («Разработка и сборка»).

**Окружение:** планы 3a-3f выполнены. Хостовый Python: `backend\.venv\Scripts\python.exe` (3.13.14). Скачивание идёт только из официальных источников: python.org, PyPI, npm, GitHub (инструменты NSIS тянет сам `tauri build`).

## Global Constraints

- Иконка: скруглённый квадрат с фиолетово-индиговым градиентом, белая пластинка со стрелкой вниз в центре; PNG 1024 рендерится через `@resvg/resvg-js`, наборы размеров и `.ico` генерирует `tauri icon`.
- Рантайм: официальный `python-3.13.x-embed-amd64.zip`, `site-packages` включён в `python313._pth`, зависимости через `pip install --target` (music-tidy, бэкенд, yt-dlp, yt-dlp-ejs), всё в ресурсах Tauri. yt-dlp обновляется в `%LOCALAPPDATA%\MyMusic\runtime\packages` без пересборки.
- Установщик NSIS, установка для текущего пользователя, WebView2 из системы, без подписи кода. Идентификатор `com.akudj.mymusic`.
- Сборка не трогает данные пользователя; установщик собирается, но не запускается: установка на машину пользователя за ним самим.
- Тексты по-русски, без длинного тире и эмодзи; коммиты с `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Встроенный Python не видит пакеты (неверный `._pth`) или подхватывает чужие (пользовательский site-packages, `PYTHONPATH`): проверка рантайма импортирует бэкенд и все тяжёлые зависимости и отдаёт схему API именно встроенным `python.exe` (Task 2).
2. Релизное приложение ищет Python не там, где он лежит в ресурсах: проверка собранного `my-music.exe` по логу (`runtime\python\python.exe`, «бэкенд готов», «интерфейс подключился») (Task 3).
3. На мелких размерах иконка превращается в пятно: в `.ico` есть 16-256, стрелка читается на 32 px (Task 1, просмотр PNG 32).
4. Повторный запуск `build-runtime.ps1` оставляет старые пакеты: папка рантайма пересоздаётся с нуля, архив берётся из кэша (Task 2).
5. В установщик попадают служебные файлы сборки (`target`, кэш, `.venv`): ресурсы ограничены `resources/runtime/` (Task 3).

---

### Task 1: Иконка приложения

**Files:**
- Create: `app/src-tauri/icons/app-icon.svg`, `app/scripts/render-icon.mjs`
- Modify: `app/package.json` (devDependency `@resvg/resvg-js`, скрипт `icon`), `app/src-tauri/icons/*` (генерация)

- [ ] **Step 1: SVG знака**

**File:** `app/src-tauri/icons/app-icon.svg`

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="1024" height="1024">
  <defs>
    <linearGradient id="mark" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#a78bfa"/>
      <stop offset="0.55" stop-color="#7c3aed"/>
      <stop offset="1" stop-color="#4338ca"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#mark)"/>
  <circle cx="32" cy="32" r="20" fill="#ffffff"/>
  <circle cx="32" cy="32" r="15.5" fill="none" stroke="#6d28d9" stroke-opacity="0.14" stroke-width="1.5"/>
  <circle cx="32" cy="32" r="10.5" fill="none" stroke="#6d28d9" stroke-opacity="0.14" stroke-width="1.5"/>
  <path d="M32 21.5v19M24.5 33.5 32 41l7.5-7.5" fill="none" stroke="#5b21b6" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
```

- [ ] **Step 2: Рендер PNG**

**File:** `app/scripts/render-icon.mjs`

```js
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
```

Run (из `app\`): `pnpm add -D @resvg/resvg-js`
**Edit:** `app/package.json`: в `scripts` после строки `"gen:api": "node scripts/gen-api.mjs",` добавить:

```json
    "icon": "node scripts/render-icon.mjs && tauri icon src-tauri/icons/app-icon.png",
```

- [ ] **Step 3: Генерация и проверка**

Run (из `app\`): `pnpm icon`
Expected: `app-icon.png` и наборы в `src-tauri/icons` (`32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.ico`, `icon.icns`, `Square*Logo.png`, `StoreLogo.png`). Папки `android` и `ios`, если CLI их создал, удаляются: приложение только для Windows.
Проверка: `32x32.png` открывается и стрелка видна; в `icon.ico` есть размеры 16, 24, 32, 48, 64, 256.

- [ ] **Step 4: Commit**

```bash
git add app/package.json app/pnpm-lock.yaml app/scripts/render-icon.mjs app/src-tauri/icons
git commit -m "Add the app icon rendered from the brand mark" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Встроенный Python-рантайм

**Files:**
- Create: `scripts/build-runtime.ps1`
- Modify: `.gitignore` (кэш сборки `build/`)

- [ ] **Step 1: Скрипт**

**File:** `scripts/build-runtime.ps1`

```powershell
# Встроенный Python для установщика: официальный embeddable-пакет python.org,
# бэкенд и music-tidy с зависимостями в Lib\site-packages. Результат лежит в
# app\src-tauri\resources\runtime\python, откуда Tauri берёт ресурсы.
param(
    [string]$PythonVersion = "3.13.14",
    [string]$MusicTidy = (Join-Path $PSScriptRoot "..\..\music-files-app")
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$target = Join-Path $root "app\src-tauri\resources\runtime\python"
$cache = Join-Path $root "build\cache"
$hostPython = Join-Path $root "backend\.venv\Scripts\python.exe"

$hostVersion = (& $hostPython -c "import platform; print(platform.python_version())").Trim()
if (-not $hostVersion.StartsWith(($PythonVersion -split "\.")[0..1] -join ".")) {
    throw "хостовый Python $hostVersion не совпадает с рантаймом $PythonVersion по major.minor: колёса не подойдут"
}

New-Item -ItemType Directory -Force $cache | Out-Null
$zip = Join-Path $cache "python-$PythonVersion-embed-amd64.zip"
if (-not (Test-Path $zip)) {
    $url = "https://www.python.org/ftp/python/$PythonVersion/python-$PythonVersion-embed-amd64.zip"
    Write-Host "Скачиваю $url"
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
}
Write-Host ("SHA256 {0}: {1}" -f (Split-Path $zip -Leaf), (Get-FileHash $zip -Algorithm SHA256).Hash)

# Рантайм собирается с нуля: старые пакеты не переживают пересборку.
if (Test-Path $target) { Remove-Item -Recurse -Force $target }
New-Item -ItemType Directory -Force $target | Out-Null
Expand-Archive -Path $zip -DestinationPath $target

# python313._pth: site-packages в путях поиска и import site для .pth-файлов пакетов.
# Сам ._pth оставляет Python изолированным: PYTHONPATH и пользовательский site не читаются.
$pth = Get-ChildItem $target -Filter "python3*._pth" | Select-Object -First 1
$lines = Get-Content $pth.FullName | Where-Object { $_ -ne "#import site" -and $_ -ne "import site" }
@($lines) + @("Lib\site-packages", "import site") | Set-Content -Encoding ascii $pth.FullName

$sitePackages = Join-Path $target "Lib\site-packages"
New-Item -ItemType Directory -Force $sitePackages | Out-Null
& $hostPython -m pip install --disable-pip-version-check --no-warn-script-location --target $sitePackages `
    (Resolve-Path $MusicTidy).Path (Join-Path $root "backend")
if ($LASTEXITCODE -ne 0) { throw "pip install не удался" }

# Обёртки командной строки рантайму не нужны.
foreach ($name in @("bin", "Scripts")) {
    $dir = Join-Path $sitePackages $name
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
}

# Проверка: встроенный Python видит свои пакеты, а не чужие, и запускает бэкенд.
$python = Join-Path $target "python.exe"
$env:PYTHONPATH = $null
& $python -c "import sys, yt_dlp, yt_dlp_ejs, musictidy, mymusic, PIL, mutagen, fastapi, uvicorn; print('пакеты:', yt_dlp.version.__version__, sys.prefix)"
if ($LASTEXITCODE -ne 0) { throw "в рантайме не хватает пакетов" }
$outside = & $python -c "import sys, os; root = os.path.normcase(sys.prefix); print('\n'.join(p for p in sys.path if p and not os.path.normcase(os.path.abspath(p)).startswith(root)))"
if ($outside) { throw "рантайм видит пути вне себя: $outside" }
$schema = Join-Path $cache "openapi-check.json"
if (Test-Path $schema) { Remove-Item $schema }
& $python -m mymusic --openapi $schema
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $schema)) { throw "встроенный Python не запускает бэкенд" }

$size = (Get-ChildItem $target -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("Рантайм готов: {0} ({1:N0} МБ)" -f $target, $size)
```

**Edit:** `.gitignore`: после строки `app/src-tauri/resources/runtime/` добавить строку `build/`.

- [ ] **Step 2: Сборка рантайма**

Run (из корня): `pwsh -File scripts/build-runtime.ps1`
Expected: строка `SHA256 python-3.13.14-embed-amd64.zip: ...`, установка пакетов, `пакеты: <версия yt-dlp> ...\runtime\python`, `Рантайм готов: ... (N МБ)`. Повторный запуск берёт архив из кэша и пересоздаёт папку рантайма.

- [ ] **Step 3: Commit**

```bash
git add scripts/build-runtime.ps1 .gitignore
git commit -m "Add the embedded Python runtime build for the installer" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Ресурсы, релизная сборка и установщик

**Files:**
- Modify: `app/src-tauri/tauri.conf.json` (`bundle.resources`)

- [ ] **Step 1: Ресурсы**

**Edit:** `app/src-tauri/tauri.conf.json`: в объект `bundle` после строки `"targets": ["nsis"],` добавить:

```json
    "resources": { "resources/runtime/": "runtime/" },
```

- [ ] **Step 2: Релизная сборка**

Run (из `app\`): `pnpm tauri build`
Expected: `src-tauri\target\release\my-music.exe` и установщик `src-tauri\target\release\bundle\nsis\My Music_0.1.0_x64-setup.exe`. При первой сборке Tauri сам скачивает инструменты NSIS.

- [ ] **Step 3: Проверка собранного приложения**

Проверка жизненного цикла (PowerShell, из `app\`), как в плане 3a, но с релизным файлом:

```powershell
$log = "$env:LOCALAPPDATA\MyMusic\logs\app.log"
$before = if (Test-Path $log) { (Get-Content $log).Count } else { 0 }
$app = Start-Process -FilePath .\src-tauri\target\release\my-music.exe -PassThru
Start-Sleep -Seconds 15
Get-Content $log | Select-Object -Skip $before
$null = $app.CloseMainWindow(); Start-Sleep -Seconds 3
Get-Process -Id $app.Id -ErrorAction SilentlyContinue
```

Expected в свежих строках: `запуск бэкенда: ...\runtime\python\python.exe -m mymusic --port 0`, `бэкенд готов: порт P`, `[ui] интерфейс подключился к сервису`; после закрытия процесса нет. Установщик не запускается: размер и путь записываются в журнал.

- [ ] **Step 4: Commit**

```bash
git add app/src-tauri/tauri.conf.json
git commit -m "Bundle the embedded runtime into the NSIS installer" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Документация

**Files:**
- Create: `README.md` (корень)
- Modify: `app/README.md` (раздел «Сборка установщика»)

- [ ] **Step 1: README проекта**

**File:** `README.md`

````markdown
# My Music

Приложение для Windows 11: скачивает музыку через yt-dlp (YouTube, YouTube Music, SoundCloud, Bandcamp и сотни других сайтов) и раскладывает библиотеку через music-tidy: исполнители и альбомы по MusicBrainz, теги, обложки, понятные имена файлов. Всё, что меняет файлы, пишется в журнал и откатывается.

## Что умеет

- **Загрузка**: ссылка или поиск, превью трека и плейлиста с прослушиванием, предсказание релиза в MusicBrainz, формат без перекодирования или MP3/M4A, пресеты, главы, SponsorBlock.
- **Очередь**: прогресс, пауза, повтор, история, уведомления Windows.
- **Организация**: спорные релизы с выбором кандидата, «Входящие», разбор любой папки с планом «было/станет», журнал с откатом.
- **Настройки**: библиотека и шаблоны путей с живым примером, cookies и проверка доступа к YouTube, ключи Last.fm и AcoustID, установка ffmpeg, JS-рантайма и fpcalc, обновление yt-dlp без переустановки.

## Устройство

- `app/`: интерфейс (React 19, TypeScript, Vite, Tailwind 4, shadcn/ui) и оболочка Tauri 2 (`app/src-tauri`: окно Mica, надзор за бэкендом, системные команды).
- `backend/`: сервис на FastAPI (`mymusic`): задания yt-dlp, организация через music-tidy, настройки в SQLite, ключи в диспетчере учётных данных Windows.
- `scripts/`: генерация типов API и сборка встроенного Python.
- `docs/superpowers/`: спецификация и планы.

music-tidy подключается как библиотека из соседней папки `..\music-files-app`.

## Разработка

```powershell
cd backend; python -m venv .venv; .venv\Scripts\pip install -e ..\..\music-files-app -e .[dev]
cd ..\app; pnpm install; pnpm tauri dev
```

Проверки: `backend\.venv\Scripts\python.exe -m pytest -q` (из `backend\`), `pnpm test`, `pnpm build`, `pnpm lint`, `cargo test` (из `app\src-tauri\`).

## Сборка установщика

```powershell
.\scripts\build-runtime.ps1
cd app; pnpm tauri build
```

Установщик для текущего пользователя: `app\src-tauri\target\release\bundle\nsis\My Music_0.1.0_x64-setup.exe`. Код не подписан, поэтому SmartScreen при первом запуске может предупредить.

## Данные

`%LOCALAPPDATA%\MyMusic`: `app.db` (настройки, задания, история, журналы прогонов), `musictidy\` (кэш, журналы, бэкап обложек), `runtime\packages\` (обновлённый yt-dlp), `tools\`, `logs\`.
````

**Edit:** `app/README.md`: после раздела `## Проверки` (перед `## Типы API`) добавить раздел:

````markdown
## Сборка установщика

```powershell
..\scripts\build-runtime.ps1
pnpm tauri build
```

`build-runtime.ps1` скачивает официальный embeddable Python 3.13 и ставит в него бэкенд, music-tidy, yt-dlp и yt-dlp-ejs (`src-tauri\resources\runtime\python`). Релизная оболочка запускает бэкенд именно оттуда. Иконка: `pnpm icon` (SVG -> PNG 1024 -> `tauri icon`).
````

- [ ] **Step 2: Commit**

```bash
git add README.md app/README.md
git commit -m "Document the project, development and the installer build" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Финальная проверка плана

- `pwsh -File scripts/build-runtime.ps1`: рантайм собирается с нуля и проходит проверку.
- `pnpm tauri build`: установщик собран, релизный `my-music.exe` запускает бэкенд из ресурсов.
- Тесты бэкенда и фронтенда, `pnpm build`, `pnpm lint`, `cargo test`: зелёные.
- Поиск длинного тире по изменённым файлам ничего не находит.
