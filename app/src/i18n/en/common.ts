/** Общие подписи: оболочка окна, меню, служебные сообщения и пустые состояния. */
export const common: Record<string, string> = {
  // Тосты и уведомления
  "Открыть": "Open",
  "Нужно выбрать релиз": "Release needs a decision",
  "{tool} установлен": "{tool} installed",
  "Не удалось установить {tool}: {reason}": "Could not install {tool}: {reason}",
  "причина неизвестна": "unknown reason",
  "yt-dlp обновлён: новая версия заработает после перезапуска сервиса":
    "yt-dlp updated: the new version works after the service restarts",
  "Перезапустить": "Restart",
  "Не удалось обновить yt-dlp: {reason}": "Could not update yt-dlp: {reason}",

  // Ошибки экрана
  "Экран сломался": "This screen broke",
  "Перезагрузить окно": "Reload window",
  "Попробовать снова": "Try again",
  "Открыть логи": "Open logs",
  "Настроить cookies": "Set up cookies",
  "Настроить прокси": "Set up proxy",
  "Открыть инструменты": "Open tools",
  "Обновить yt-dlp": "Update yt-dlp",
  "Обновление yt-dlp запущено, ход виден в настройках, раздел «Инструменты»":
    "yt-dlp update started, follow its progress in Settings, Tools",
  "Открыть настройки": "Open settings",
  "Повторить": "Retry",
  "Неизвестная ошибка": "Unknown error",
  "Закрыть": "Close",

  // Активные загрузки
  "Загрузки: {count}, {percent}": "Downloads: {count}, {percent}",
  "Загрузки: {percent}": "Downloads: {percent}",
  "Загрузки": "Downloads",
  "Открыть очередь": "Open queue",

  // Связь с сервисом
  "Сервис не запускается: {message}": "Service won't start: {message}",
  "Соединение потеряно, перезапускаю сервис...": "Connection lost, restarting the service...",
  "Перезапускаю сервис...": "Restarting the service...",
  "Запускаю сервис...": "Starting the service...",
  "Соединение потеряно, переподключаюсь...": "Connection lost, reconnecting...",

  // Кнопки окна и строка заголовка
  "Свернуть": "Minimize",
  "Восстановить": "Restore",
  "Развернуть": "Maximize",
  "Поиск и команды": "Search and commands",

  // Меню
  "Загрузка": "Download",
  "Очередь": "Queue",
  "Организация": "Organize",
  "Настройки": "Settings",
  "Разделы": "Sections",
  "Развернуть меню": "Expand menu",
  "Свернуть меню": "Collapse menu",

  // Палитра команд
  "Палитра команд": "Command palette",
  "Переход по разделам и быстрые действия": "Jump to sections and run quick actions",
  "Раздел или команда...": "Section or command...",
  "Ничего не найдено": "Nothing found",
  "Требует решения": "Needs a decision",
  "Входящие": "Incoming",
  "Разобрать папку": "Organize a folder",
  "Журнал организации": "Organization journal",
  "Шаблоны путей": "Path templates",
  "Ключи API": "API keys",
  "Инструменты и yt-dlp": "Tools and yt-dlp",
  "Оформление": "Appearance",

  // Счётчик у пункта меню
  "{label}: {badge}": "{label}: {badge}",
}
