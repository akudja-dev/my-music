/**
 * Английские переводы экрана загрузки: ввод ссылки, превью, выбор треков, опции.
 * Ключ - русская строка из интерфейса.
 */
export const downloadUi: Record<string, string> = {
  "«{title}» в очереди": "\"{title}\" queued",
  "«{title}» в очереди: {tracks}": "\"{title}\" queued: {tracks}",
  "Альбом": "Album",
  "В медиатеке: {count}": "In your library: {count}",
  "Вставьте ссылку или введите запрос": "Paste a link or type a search query",
  "Вставьте ссылку или найдите трек: превью, формат и аккуратный файл в библиотеке.":
    "Paste a link or find a track: a preview, the format, and a tidy file in your library.",
  "Выбрать всё": "Select all",
  "Загружаю превью": "Loading preview",
  "Загрузка": "Download",
  "Как альбом": "As an album",
  "Назад": "Back",
  "Найти": "Search",
  "Не удалось поставить в очередь": "Could not add to the queue",
  "Отдельные треки": "Separate tracks",
  "Открыть": "Open",
  "Открыть {count}": "Open {count}",
  "Открыть очередь": "Open queue",
  "Плейлист": "Playlist",
  "Похоже, этот трек уже есть в медиатеке": "Looks like this track is already in your library",
  "Режим загрузки": "Download mode",
  "Скачать": "Download",
  "Скачать повторно": "Download again",
  "Снять всё": "Clear all",
  "Ссылка или поисковый запрос": "Link or search query",
  "Фильтр по названию или исполнителю": "Filter by title or artist",
  "Фильтр треков": "Filter tracks",
  "Этот трек уже есть в медиатеке": "This track is already in your library",
  "разбивка на {tracks} по главам": "split into {tracks} by chapters",
  "Порядок треков даст номера, опознание будет искать один релиз":
    "Track order sets the numbers, and matching looks for a single release",
  "Название альбома": "Album title",
  "Исполнитель альбома": "Album artist",
  "Год": "Year",
  "Метаданные": "Metadata",
  "Попадут в теги файла; организация может уточнить их по MusicBrainz":
    "They go into the file tags; organizing can refine them from MusicBrainz",
  "Название": "Title",
  "Исполнитель": "Artist",
  "Номер трека": "Track number",
  "Опции": "Options",
  "Формат и обработка этой загрузки": "Format and processing for this download",
  "Сохранить как пресет": "Save as preset",
  "Пресет": "Preset",
  "Свои настройки": "Custom settings",
  "Формат": "Format",
  "Оригинал": "Original",
  "Качество MP3": "MP3 quality",
  "320 CBR для любых плееров, V0 меньше по размеру": "320 CBR works in any player, V0 is smaller",
  "Вырезать немузыкальные вставки": "Cut out non-musical segments",
  "Аудиопотоки ({count})": "Audio streams ({count})",
  "Кодек": "Codec",
  "Битрейт": "Bitrate",
  "Частота": "Sample rate",
  "Размер": "Size",
  "Пресет «{name}» сохранён": "Preset \"{name}\" saved",
  "Не удалось сохранить пресет": "Could not save the preset",
  "Новый пресет": "New preset",
  "Запомнит формат, качество и SponsorBlock для следующих загрузок.":
    "Remembers the format, quality, and SponsorBlock for future downloads.",
  "Например, MP3 для машины": "For example, MP3 for the car",
  "Отмена": "Cancel",
  "Сохранить": "Save",

  // BatchPreview: несколько ссылок
  "Несколько ссылок": "Multiple links",
  "Каждая ссылка станет отдельным заданием с общими опциями.":
    "Each link becomes its own job with shared options.",
  "Открыты первые {max} ссылок, ещё {dropped} пропущено: добавьте их следующим заходом.":
    "Opened the first {max} links; {dropped} skipped: add them next time.",
  "В очереди {count}": "{count} in the queue",
  "«{title}»: {error}": "\"{title}\": {error}",
  "не поставлено в очередь": "not added to the queue",
  "Скачать всё ({count})": "Download all ({count})",
  "Не открылось": "Could not open",
  "Повторить": "Retry",
  "Трек, {duration}": "Track, {duration}",
  "Альбом, {tracks}": "Album, {tracks}",
  "Плейлист, {tracks}": "Playlist, {tracks}",
  ", всё уже скачано": ", already downloaded",
  ", в медиатеке уже {tracks}": ", {tracks} already in your library",
  "Готово к загрузке": "Ready to download",

  // ChaptersCard
  "Главы": "Chapters",
  "{count} в видео": "{count} in the video",
  "Разбить на треки по главам": "Split into tracks by chapters",
  "Номер главы станет номером трека, название видео альбомом":
    "The chapter number becomes the track number, the video title becomes the album",

  // ClipboardHint
  "В буфере ссылка": "Link in the clipboard",
  "Вставить": "Paste",
  "Скрыть подсказку": "Hide the hint",

  // DownloadBar
  "Что произойдёт": "What will happen",

  // EntryList
  "Треки": "Tracks",
  "Уже скачано": "Already downloaded",
  "Недоступно": "Unavailable",

  // PlaylistPreview
  "Проверить в MusicBrainz": "Check in MusicBrainz",
  "Скачать {chosen} из {available}": "Download {chosen} of {available}",
  "одним альбомом": "as one album",

  // PredictionCard
  "Как будет сохранено": "How it will be saved",
  "Прогноз по MusicBrainz; окончательно решит организация после загрузки":
    "A MusicBrainz estimate; organizing makes the final call after the download",
  "Проверка найдёт релиз и покажет, куда лягут файлы и какая будет обложка.":
    "The check finds the release and shows where the files will land and which cover you get.",
  "Ищу релиз": "Looking up the release",
  "Прогноз не получился": "Could not build the estimate",
  "Совпадение {percent}": "Match {percent}",
  "Открыть в MusicBrainz": "Open in MusicBrainz",
  "и ещё {count}": "and {count} more",

  // RecentDownloads
  "Недавние загрузки": "Recent downloads",
  "Без названия": "Untitled",
  "Показать в проводнике": "Show in File Explorer",

  // SearchResults
  "Результаты поиска: {query}": "Search results: {query}",
  "Где искать": "Where to search",
  "Песни": "Songs",
  "Альбомы": "Albums",
  "в YouTube Music": "on YouTube Music",
  "Ничего не нашлось": "Nothing found",
  "Попробуйте другой источник или уточните запрос": "Try another source or refine the query",
  "Ищу": "Searching",

  // SourceChips
  "Работает с": "Works with",
  "и сотнями других сайтов, которые знает yt-dlp": "and hundreds of other sites yt-dlp knows",
}
