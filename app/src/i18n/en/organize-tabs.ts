/**
 * Английские переводы: вкладки «Организация» (входящие, решения, разбор папки,
 * журнал), таблица сопоставления и статус организатора.
 * Ключ - русская строка из интерфейса.
 */
export const organizeTabs: Record<string, string> = {
  // DecisionsTab.tsx
  "Решать нечего": "Nothing to decide",
  "Здесь появятся загрузки, для которых нашлось несколько похожих релизов":
    "Uploads with several similar releases will show up here",
  "Открыть входящие": "Open Incoming",
  "Загружаю решения": "Loading decisions",

  // DecisionList.tsx
  "Спорные группы": "Ambiguous groups",

  // FolderTab.tsx
  "Не удалось начать разбор": "Could not start the run",
  "Новый разбор": "New run",
  "Разбор не удался": "The run failed",
  "Предупреждения": "Warnings",
  "Не прочитано: {count}": "Could not read: {count}",
  "{mode}, начат {when}": "{mode}, started {when}",
  "Загружаю разбор": "Loading the run",

  // GroupFiles.tsx, RunGroupCard.tsx
  "Файлы группы": "Group files",

  // InboxTab.tsx
  "{what}: {count} в библиотеке": "{what}: {count} in the library",
  "{first} (и ещё {count})": "{first} (and {count} more)",
  "{what}: ничего не перемещено": "{what}: nothing moved",
  "inbox:{what}: {count}": "{what}: {count}",
  "Опознаю по отпечатку": "Identifying by fingerprint",
  "Опознаю заново": "Re-identifying",
  "Не удалось поставить опознание": "Could not queue identification",
  "Принято как есть": "Accepted as is",
  "Не удалось принять файлы": "Could not accept the files",
  "По указанному релизу": "Assigned release",
  "Не удалось применить релиз": "Could not apply the release",
  "В корзине: {count}": "In the trash: {count}",
  "Не удалось убрать в корзину": "Could not move to trash",
  "Во входящих пусто": "Incoming is empty",
  "Сюда попадают загрузки, которые не удалось опознать: их можно опознать заново, указать релиз или принять как есть":
    "Uploads that could not be identified land here: re-identify them, set a release or accept them as is",
  "Перейти к загрузке": "Go to downloads",
  "Выбрано: {count}": "Selected: {count}",
  "Опознать заново": "Re-identify",
  "По отпечатку": "By fingerprint",
  "Указать релиз...": "Set release...",
  "Принять как есть": "Accept as is",
  "В корзину": "Move to trash",
  "Снять выбор": "Clear selection",
  "Принять как есть можно, когда у каждого выбранного файла есть исполнитель и название":
    "You can accept files as is when every selected file has an artist and a title",
  "Поиск во входящих": "Search incoming",
  "Название, исполнитель или файл": "Title, artist or file",
  "Перечитать входящие": "Refresh incoming",
  "Выбрать все": "Select all",
  "Найдено: {shown} из {total}": "Found: {shown} of {total}",
  "Все файлы во входящих": "All incoming files",
  "Файлы во входящих": "Incoming files",
  "Ничего не нашлось": "Nothing found",
  "Выбрано: {count}. Файлы лягут по трекам и тегам этого релиза MusicBrainz.":
    "Selected: {count}. The files will be placed by the tracks and tags of this MusicBrainz release.",
  "Отправить в корзину?": "Move to trash?",
  "В корзину Windows: {count}. Оттуда файлы можно восстановить.": "To the Windows trash: {count}. You can restore the files from there.",
  "Отмена": "Cancel",
  "Загружаю входящие": "Loading incoming",

  // InboxRow.tsx
  "Выбрать: {title}": "Select: {title}",
  "Требует решения": "Needs a decision",
  "Действия: {title}": "Actions: {title}",
  "Опознать по отпечатку": "Identify by fingerprint",
  "Принять как есть: нет исполнителя или названия": "Accept as is: no artist or title",
  "Показать в проводнике": "Show in File Explorer",
  "Открыть источник": "Open the source page",

  // JournalTab.tsx
  "Журнал пуст": "The journal is empty",
  "Здесь появятся прогоны организации: после загрузок, решений, входящих и разбора папок":
    "Organize runs will show up here: after downloads, decisions, incoming files and folder runs",
  "Разобрать папку": "Analyze a folder",
  "Прогоны": "Runs",
  "{when}, перемещено {moved}, теги {tagged}, обложки {covers}": "{when}, moved {moved}, tags {tagged}, covers {covers}",
  "Отменён": "Rolled back",
  "Применён": "Applied",
  "Загружаю журнал": "Loading the journal",

  // JournalDetail.tsx
  "Не удалось проверить откат": "Could not check the rollback",
  "Прогон отменён, не получилось: {count}": "Run rolled back, but {count} failed",
  "Прогон отменён: файлы вернулись на места": "Run rolled back: the files are back where they were",
  "Не удалось отменить прогон": "Could not roll back the run",
  "Операции прогона": "Run operations",
  "Перемещено": "Moved",
  "Теги": "Tags",
  "Обложки": "Covers", // JournalDetail.tsx, RunSetup.tsx
  "Отменён {when}": "Rolled back {when}",
  "Отменить прогон": "Roll back the run",
  "Операции": "Operations",
  "Показать ещё ({count})": "Show more ({count})",
  "Показаны первые 1000 операций": "Showing the first 1000 operations",
  "Отменить прогон?": "Roll back the run?",
  "Не отменять": "Don't roll back",

  // MappingTable.tsx
  "Сопоставление файлов с треками релиза": "Mapping files to release tracks",
  "Файл": "File",
  "Трек релиза": "Release track",
  "Разница": "Difference",
  "Не сопоставлен": "Not mapped",
  "Расхождение больше {seconds} с": "Off by more than {seconds} s",
  "Без файла ({count}): ": "No file ({count}): ",
  "Без файла: ": "No file: ",
  " и ещё {count}": " and {count} more",

  // OrganizerStatus.tsx
  "{current} из {total}": "{current} of {total}",
  "Организатор работает": "The organizer is working",
  "ещё {count} в очереди": "{count} more in the queue",

  // RunGroupCard.tsx
  "Применить: {title}": "Apply: {title}",
  "станет": "becomes",
  "Применено": "Applied",
  "Выбрать релиз": "Choose a release",
  "Указать релиз": "Set a release",
  "Свернуть файлы": "Hide files",
  "Показать файлы": "Show files",
  "остаётся на месте": "stays in place",
  "Новая обложка": "New cover",

  // RunProgress.tsx
  "Ход разбора": "Run progress",
  "{stage}: ход": "{stage}: progress",
  "Считаю файлы...": "Counting files...",
  "осталось ~{duration}": "~{duration} left",
  "Групп разобрано: {count}": "Groups processed: {count}",
  "Прерываю...": "Canceling...",
  "Прервать": "Cancel",

  // RunSetup.tsx
  "Папка для разбора": "Folder to analyze",
  "Что разобрать": "What to analyze",
  "Вся медиатека": "The whole collection",
  "Вся библиотека": "The whole library",
  "Входящие": "Incoming",
  "Другая папка": "Another folder",
  "Выбрать...": "Choose...",
  "Библиотека не выбрана.": "No library selected.",
  "Открыть настройки": "Open settings",
  "Режим": "Mode",
  "Обычный": "Normal",
  "Только отпечаток": "Fingerprint only",
  "Только имена": "Names only",
  "Теги, названия и отпечатки: опознание по всему, что есть": "Tags, titles and fingerprints: identify by everything available",
  "Звук важнее тегов: для файлов с неверными тегами": "Audio beats tags: for files with wrong tags",
  "Без сети: аккуратные имена и папки по текущим тегам": "No network: tidy names and folders from the current tags",
  "Источники": "Sources",
  "Найти и встроить официальные обложки": "Find and embed official covers",
  "Жанры из Last.fm": "Genres from Last.fm",
  "Нужен ключ Last.fm в настройках": "Requires a Last.fm key in settings",
  "Отпечатки AcoustID": "AcoustID fingerprints",
  "Опознание по звуку, нужен fpcalc и ключ AcoustID": "Identify by audio, needs fpcalc and an AcoustID key",
  "Начать разбор": "Start the run",
  "Сначала только анализ: файлы не тронутся, пока вы не примените план.":
    "Analysis only at first: files stay untouched until you apply the plan.",
  "Папка не выбрана": "No folder selected",
}
