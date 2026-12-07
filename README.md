# My Music

Приложение для Windows 11: скачивает музыку через yt-dlp (YouTube, YouTube Music, SoundCloud, Bandcamp и сотни других сайтов) и раскладывает библиотеку через music-tidy: исполнители и альбомы по MusicBrainz, теги, обложки, понятные имена файлов. Всё, что меняет файлы, пишется в журнал и откатывается.

## Что умеет

- **Загрузка**: ссылка или поиск, превью трека и плейлиста с прослушиванием, предсказание релиза в MusicBrainz, формат без перекодирования или MP3/M4A, пресеты, главы, SponsorBlock.
- **Очередь**: прогресс, пауза, повтор, история, уведомления Windows.
- **Организация**: спорные релизы с выбором кандидата, «Входящие», разбор любой папки с планом «было/станет», журнал с откатом.
- **Медиатека**: папка, где хранится музыка, можно сетевую (`\\сервер\папка`). Разобранное едет туда, в уже существующую папку исполнителя. Превью отмечает треки, которые там уже есть, и снимает их с выбора; после скачивания отпечаток Chromaprint ловит дубли под другим названием, такие файлы ждут во «Входящих».
- **Настройки**: библиотека и шаблоны путей с живым примером, cookies и проверка доступа к YouTube, ключи Last.fm и AcoustID, установка ffmpeg, JS-рантайма и fpcalc, обновление yt-dlp без переустановки.

## Устройство

- `app/`: интерфейс (React 19, TypeScript, Vite, Tailwind 4, shadcn/ui) и оболочка Tauri 2 (`app/src-tauri`: матовое окно с системным блюром (acrylic), надзор за бэкендом, системные команды).
- `backend/`: сервис на FastAPI (`mymusic`): задания yt-dlp, организация через music-tidy, настройки в SQLite, ключи в диспетчере учётных данных Windows.
- `scripts/`: генерация типов API и сборка встроенного Python.
- `docs/superpowers/`: спецификация и планы.

music-tidy подключается как библиотека. Его исходники лежат в `backend\vendor\music-tidy`: пакета нет на PyPI, и без копии джоба бэкенда в CI не собралась бы. Копия обновляется из соседнего чекаута `..\music-files-app` скриптом `scripts\sync-music-tidy.ps1`, а `scripts\check.ps1` сверяет их.

## Разработка

```powershell
cd backend; python -m venv .venv; .venv\Scripts\pip install -c ..\scripts\runtime-constraints.txt -e vendor\music-tidy -e .[dev]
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
