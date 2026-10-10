# Бэкенд My Music

Python-процесс, который запускает оболочка Tauri. Внутри FastAPI на
`127.0.0.1`, загрузка через yt-dlp, организация через music-tidy.

## Установка для разработки

```powershell
cd E:\Claude_projects\my-music\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ..\..\music-files-app
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"
```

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
Тестовые аудиофайлы генерирует ffmpeg из PATH.

## Схема API

```powershell
.\.venv\Scripts\python.exe -m mymusic --openapi ..\app\src\api\openapi.json
```
