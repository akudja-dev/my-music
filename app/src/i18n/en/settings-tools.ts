/** Настройки: оформление, ключи API, инструменты, yt-dlp и «О программе». */
export const settingsTools: Record<string, string> = {
  // Оформление
  "Язык": "Language",
  "Язык интерфейса": "Interface language",
  "Язык интерфейса. При первом запуске выбирается до начала работы.":
    "Interface language. On first launch it is chosen before the app starts.",
  "Акцентный цвет": "Accent color",
  "Выбранный раздел, вкладки и полосы прогресса. Кнопки остаются белыми.":
    "The selected section, tabs, and progress bars. Buttons stay white.",
  "Свёрнутое меню": "Collapsed menu",
  "Слева остаются только значки разделов": "Only section icons stay on the left",
  "Розовый": "Pink",
  "Небесный": "Sky",
  "Мятный": "Mint",
  "Лавандовый": "Lavender",
  "Персиковый": "Peach",
  "Золотистый": "Gold",
  "Как в Windows": "Match Windows",

  // Ключи API
  "Ключи API": "API keys",
  "Бесплатные и необязательные. Хранятся в диспетчере учётных данных Windows, после сохранения значение не показывается.":
    "Free and optional. Stored in Windows Credential Manager; once saved, the value is never shown again.",
  "Проверить ключи": "Check keys",
  "Не удалось проверить ключи": "Could not check the keys",
  "Перенос ключей": "Transfer keys",
  "{label} сохранён": "{label} saved",
  "{label} удалён": "{label} removed",
  "Не удалось сохранить ключ": "Could not save the key",
  "Задан": "Set",
  "Не задан": "Not set",
  "Получить ключ": "Get a key",
  "Новое значение {label}": "New value for {label}",
  "Новый ключ заменит сохранённый": "A new key will replace the saved one",
  "Вставьте ключ": "Paste a key",
  "Сохранить": "Save",
  "Удалить {label}": "Remove {label}",

  // Инструменты
  "Программы": "Programs",
  "Нужны для загрузки и опознания. Приложение может поставить их само в свою папку.":
    "Needed for downloads and recognition. The app can install them into its own folder.",
  "Внешняя программа для загрузок": "External program for downloads",
  "версия {version}": "version {version}",
  "{label} уже ставится": "{label} is already being installed",
  "Не удалось начать установку {label}": "Could not start the installation of {label}",
  "Где лежит {label}": "Where is {label}",
  "Программа": "Program",
  "Найден": "Found",
  "Не найден": "Not found",
  "Переустановить": "Reinstall",
  "Установить": "Install",
  "Указать путь...": "Set path...",
  "Сбросить путь": "Reset path",
  "Скачиваю {label}...": "Downloading {label}...",
  "Установка {label}": "Installing {label}",

  // yt-dlp
  "Скачивает музыку с YouTube и сотен других сайтов. Обновляется отдельно от приложения: сайты меняются часто.":
    "Downloads music from YouTube and hundreds of other sites. Updates separately from the app: sites change often.",
  "Версия": "Version",
  "yt-dlp-ejs не найден": "yt-dlp-ejs not found",
  "не найден": "not found",
  "Канал обновлений": "Update channel",
  "Nightly получает исправления раньше, stable надёжнее": "Nightly gets fixes first, stable is more reliable",
  "Обновления": "Updates",
  "Скачиваю новую версию...": "Downloading a new version...",
  "Не удалось обновить: {reason}": "Could not update: {reason}",
  "причина неизвестна": "unknown reason",
  "Новая версия установлена. Она заработает после перезапуска сервиса":
    "The new version is installed. It starts working after the service restarts.",
  "Доступна версия {version}": "Version {version} is available",
  "Установлена последняя версия": "The latest version is installed",
  "Последняя проверка {when}": "Last checked {when}",
  "Обновления ещё не проверялись": "Updates have not been checked yet",
  "Перезапустить сервис": "Restart the service",
  "Обновить до {version}": "Update to {version}",
  "Проверить обновления": "Check for updates",
  "Не удалось проверить обновления": "Could not check for updates",
  "Не удалось начать обновление": "Could not start the update",

  // О программе
  "Загрузка музыки через yt-dlp и порядок в библиотеке через music-tidy":
    "Download music with yt-dlp and keep the library tidy with music-tidy",
  "Логи": "Logs",
  "Журналы оболочки и сервиса пригодятся, если что-то пошло не так":
    "Shell and service logs help when something goes wrong",
  "Папка логов открывается из приложения, в браузере она недоступна":
    "The logs folder opens from the app; in the browser it is unavailable",
  "Открыть папку логов": "Open logs folder",
}
