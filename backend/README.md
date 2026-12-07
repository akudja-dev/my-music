# Бэкенд My Music

Python-процесс, который запускает оболочка Tauri. Внутри FastAPI на
`127.0.0.1`, загрузка через yt-dlp, организация через music-tidy.

## Установка для разработки

Из корня проекта:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -c ..\scripts\runtime-constraints.txt -e vendor\music-tidy
.\.venv\Scripts\python.exe -m pip install -c ..\scripts\runtime-constraints.txt -e ".[dev]"
```

Ограничения `scripts\runtime-constraints.txt` задают те же версии, с которыми собран встроенный рантайм: по ним CI проверяет схему OpenAPI, чтобы она совпадала с установщиком, а не с тем, что pip выбрал сегодня. music-tidy не опубликован на PyPI, поэтому в `backend\vendor\music-tidy` лежит копия его исходников. Если рядом есть чекаут `..\..\music-files-app`, можно поставить его вместо копии, но перед коммитом обновите копию: `powershell -File ..\scripts\sync-music-tidy.ps1`. Расхождения ловит `scripts\check.ps1`.

## Запуск

```powershell
$env:MYMUSIC_TOKEN = "dev-token"
.\.venv\Scripts\python.exe -m mymusic --port 8765 --verbose
```

Без токена бэкенд не стартует. В stdout печатается строка
`MYMUSIC_READY {"port": ..., "pid": ...}`, по ней оболочка узнаёт порт.
Режим `--dev` без переменной сам придумывает токен и печатает его.

| Переменная | Зачем |
|---|---|
| `MYMUSIC_TOKEN` | токен API: заголовок `Authorization: Bearer` или параметр `t` |
| `MYMUSIC_PARENT_PID` | PID оболочки: если она исчезла, бэкенд завершается |
| `MYMUSIC_ORIGINS` | дополнительные разрешённые Origin через запятую |

Код выхода 75 означает «перезапустите меня» (после обновления yt-dlp).

## Данные

`%LOCALAPPDATA%\MyMusic`: `app.db`, `musictidy\` (кэш, журналы, выбор),
`runtime\packages\` (обновлённый yt-dlp), `tools\`, `cache\preview\`, `logs\`.

## Тесты

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Сеть тестам не нужна: yt-dlp, ytmusicapi, MusicBrainz и SponsorBlock подменяются.
Тестовые аудиофайлы генерирует ffmpeg из PATH: без него часть тестов молча
пропускается, поэтому в CI ffmpeg должен быть установлен.

Полная проверка перед коммитом (бэкенд, интерфейс, оболочка, схема API):

```powershell
powershell -ExecutionPolicy Bypass -File ..\scripts\check.ps1
```

## Схема API

Типы интерфейса генерируются из OpenAPI бэкенда, отдельный `openapi.json` в
репозитории не хранится:

```powershell
cd ..\app
pnpm gen:api          # обновить src/api/schema.d.ts
pnpm gen:api:check    # проверить, что схема не разъехалась (это делает CI)
```

## Сборка рантайма

`scripts\build-runtime.ps1` собирает встроенный Python для установщика.
Версии зависимостей зафиксированы в `scripts\runtime-constraints.txt`, архив
Python сверяется по SHA256, версия music-tidy сверяется с исходниками: берётся
соседний чекаут `..\music-files-app`, а если его нет, `backend\vendor\music-tidy`.
После обновления зависимостей перегенерируйте ограничения: `scripts\freeze-runtime.py`.
