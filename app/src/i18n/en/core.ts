/**
 * Английские переводы основных экранов: мастер настройки, сообщения API,
 * метки источников и год релиза. Ключ - русская строка из интерфейса.
 */
export const core: Record<string, string> = {
  // Мастер первого запуска (Onboarding.tsx)
  "Библиотека": "Library",
  "Где будет жить музыка": "Where your music will live",
  "Ключи": "Keys",
  "Жанры и опознание по звуку": "Genres and audio recognition",
  "Инструменты": "Tools",
  "Программы для загрузки": "Programs for downloading",
  "Добро пожаловать в My Music": "Welcome to My Music",
  "Три коротких шага. Любой можно пропустить и вернуться к нему в настройках.":
    "Three short steps. You can skip any of them and come back to it in Settings.",
  "Шаги настройки": "Setup steps",
  "Шаг {step}": "Step {step}",
  "Назад": "Back",
  "Пропустить настройку": "Skip setup",
  "Начать работу": "Get started",
  "Далее": "Next",

  // Шаг «Ключи» (KeysStep.tsx)
  "Ключи бесплатные и необязательные. Last.fm даёт жанры, AcoustID опознаёт трек по звуку, когда тегов нет.":
    "The keys are free and optional. Last.fm provides genres, AcoustID recognizes a track by its audio when there are no tags.",

  // Шаг «Библиотека» (LibraryStep.tsx)
  "Папка библиотеки": "Library folder",
  "В папке библиотеки музыка раскладывается по исполнителям и альбомам. Новые загрузки сначала попадают во «Входящие» внутри неё.":
    "Music in the library folder is sorted by artists and albums. New downloads land in Incoming inside it first.",
  "Папка библиотеки выбрана": "Library folder selected",
  "Входящие: {path}": "Incoming: {path}",
  "Изменить...": "Change...",
  "Предлагаю папку": "Suggested folder",
  "Использовать её": "Use this folder",
  "Другая папка...": "Another folder...",

  // Шаг «Инструменты» (ToolsStep.tsx)
  "Для загрузки нужны ffmpeg и JS-рантайм, для опознания по звуку fpcalc. Приложение поставит их само в свою папку.":
    "Downloading needs ffmpeg and a JS runtime, audio recognition needs fpcalc. The app installs them into its own folder.",

  // Сообщения API (client.ts, backend.ts)
  "Нет соединения с сервисом": "No connection to the service",
  "Ошибка сервиса ({status})": "Service error ({status})",
  "Сервис вернул пустой ответ": "The service returned an empty response",
  "Сервис ещё не запущен": "The service is not running yet",
  "не задан адрес бэкенда (VITE_BACKEND_URL и VITE_BACKEND_TOKEN)":
    "backend address is not set (VITE_BACKEND_URL and VITE_BACKEND_TOKEN)",

  // Метки источников и год релиза (url.ts, release.ts)
  "Яндекс Музыка": "Yandex Music",
  "Другой сайт": "Other site",
  "{year} (оригинал {original})": "{year} (original {original})",
}
