/**
 * Английские переводы: очередь загрузок, статусы заданий и треков, мини-плеер.
 * Ключ - русская строка из интерфейса; статусы помечены контекстом `status:`.
 */
export const queuePlayer: Record<string, string> = {
  // Статусы заданий и треков (queue/status.ts)
  "status:В очереди": "Queued",
  "status:Пауза": "Paused",
  "status:Отменено": "Canceled",
  "status:Ошибка": "Failed",
  "status:Обработка: {done} из {total}": "Processing: {done} of {total}",
  "status:Обработка": "Processing",
  "status:Загрузка: {done} из {total}": "Downloading: {done} of {total}",
  "status:Загрузка": "Downloading",
  "status:Организация": "Organizing",
  "status:Требует решения": "Needs a decision",
  "status:Ошибка организации": "Organization failed",
  "status:Готово частично: {done} из {total}": "Partly done: {done} of {total}",
  "status:Готово": "Done",
  "status:Во входящих": "In inbox",
  "status:В библиотеке": "In library",
  "status:Скачано": "Downloaded",

  // Очередь: страница и вкладка «Активные» (queue/QueuePage.tsx, queue/ActiveJobs.tsx)
  "Очередь": "Queue",
  "Загрузки в работе и история скачанного.": "Active downloads and your download history.",
  "Активные": "Active",
  "История": "History",
  "Очередь пуста": "The queue is empty",
  "Поставленные загрузки появятся здесь, а скачанное останется в истории":
    "Queued downloads appear here, and downloaded ones stay in history",
  "Перейти к загрузке": "Go to downloads",
  "{jobs} в работе": "{jobs} in progress",
  "С ошибками: {jobs}": "{jobs} with errors",
  "Всё скачано": "All downloaded",
  "Убрано из списка: {count}": "Removed from the list: {count}",
  "Не удалось очистить": "Could not clear",
  "Очистить завершённые": "Clear finished",
  "Загружаю очередь": "Loading the queue",

  // Вкладка «История» (queue/HistoryList.tsx)
  "Поиск по истории": "Search history",
  "Название, исполнитель или альбом": "Title, artist or album",
  "Ничего не нашлось": "Nothing found",
  "Здесь появится всё скачанное": "Everything you download appears here",
  "Попробуйте другой запрос": "Try a different search",
  "С источником и итоговым путём каждого файла": "With the source and final path of every file",
  "Загружаю...": "Loading...",
  "Показать ещё": "Show more",
  "Без названия": "Untitled",
  "Файла больше нет: {path}": "The file is gone: {path}",
  "Путь неизвестен": "Path unknown",
  "Открыть источник": "Open source page",
  "Загружаю историю": "Loading history",

  // Карточка задания и его треки (queue/JobCard.tsx, queue/JobItems.tsx, queue/ItemError.tsx)
  "Пауза": "Pause",
  "Продолжить": "Resume",
  "Отменить": "Cancel",
  "Повторить": "Retry",
  "Показать в проводнике": "Show in File Explorer",
  "Убрать из списка": "Remove from the list",
  "Действие не удалось": "Action failed",
  "Альбом": "Album",
  "Плейлист": "Playlist",
  "осталось {duration}": "{duration} left",
  "Перейти к решению": "Make a decision",
  "Прогресс: {title}": "Progress: {title}",
  "Треки ({count})": "Tracks ({count})",
  "Треки: {title}": "Tracks: {title}",
  "Показать в проводнике: {title}": "Show in File Explorer: {title}",

  // Мини-плеер и прослушивание (player/MiniPlayer.tsx, player/PlayButton.tsx, ...)
  "Играть": "Play",
  "Слушать": "Play",
  "Прослушивание": "Playback",
  "Закрыть плеер": "Close player",
  "Позиция": "Position",
  "Позиция прослушивания": "Playback position",
  "Включить звук": "Unmute",
  "Выключить звук": "Mute",
  "Громкость": "Volume",
  "Не удалось воспроизвести: превью устарело или сервис недоступен":
    "Could not play: the preview is outdated or the service is unavailable",
}
