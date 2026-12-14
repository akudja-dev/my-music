/**
 * Английские переводы: карточки кандидатов, план разбора, журнал, решения.
 * Ключ - русская строка из интерфейса.
 */
export const organizeCore: Record<string, string> = {
  // Части скора (labels.ts)
  "Число треков": "Track count",
  "Названия треков": "Track titles",
  "Исполнитель": "Artist",
  "Длительности": "Durations",
  "Название альбома": "Album title",
  "Покрытие отпечатками": "Fingerprint coverage",
  "Отпечаток AcoustID": "AcoustID fingerprint",
  "Сборник": "Compilation",
  "Поправка": "Adjustment",

  // Типы релиза (labels.ts)
  "Альбом": "Album",
  "Сингл": "Single",
  "EP": "EP",
  "Саундтрек": "Soundtrack",
  "Концерт": "Live",
  "Трансляция": "Broadcast",
  "Другое": "Other",

  // Статус релиза (labels.ts)
  "Официальный": "Official",
  "Промо": "Promo",
  "Бутлег": "Bootleg",
  "Псевдорелиз": "Pseudo-release",

  // Теги файла (labels.ts)
  "Без тегов": "No tags",

  // Статусы групп (runLabels.ts)
  "status:Надёжно": "Confident",
  "status:Выбрано": "Selected",
  "status:Как есть": "As is",
  "status:Спорно": "Uncertain",
  "status:Не опознано": "Not recognized",
  "status:Пропущено": "Skipped",
  "status:Ошибка": "Error",

  // Стадии и состояния разбора (runLabels.ts)
  "status:Чтение файлов": "Reading files",
  "status:Отпечатки": "Fingerprints",
  "status:Опознание и план": "Identification and plan",
  "status:Запись": "Writing",
  "status:Подготовка": "Preparing",
  "status:Идёт разбор": "Run in progress",
  "status:План готов": "Plan ready",
  "status:Разбор не удался": "Run failed",
  "status:Разбор прерван": "Run canceled",

  // Режимы разбора (runLabels.ts)
  "status:Обычный": "Normal",
  "status:Только отпечаток": "Fingerprint only",
  "status:Только имена": "Rename only",

  // Пути и значения тегов (runLabels.ts)
  "status:корень папки": "folder root",
  "status:пусто": "empty",

  // Поля тегов (runLabels.ts)
  "status:Название": "Title",
  "status:Исполнитель": "Artist",
  "status:Альбом": "Album",
  "status:Исполнитель альбома": "Album artist",
  "status:Номер трека": "Track number",
  "status:Всего треков": "Total tracks",
  "status:Диск": "Disc",
  "status:Всего дисков": "Total discs",
  "status:Дата": "Date",
  "status:Год": "Year",
  "status:Год оригинала": "Original year",
  "status:Жанр": "Genre",
  "status:Лейбл": "Label",
  "status:Каталожный номер": "Catalog number",
  "status:Страна": "Country",
  "status:Тип релиза": "Release type",
  "status:Сборник": "Compilation",
  "status:Дата оригинала": "Original date",
  "status:Композитор": "Composer",
  "status:ISRC": "ISRC",
  "status:Комментарий": "Comment",
  "status:ID записи MusicBrainz": "MusicBrainz recording ID",
  "status:ID релиза MusicBrainz": "MusicBrainz release ID",
  "status:ID группы релизов MusicBrainz": "MusicBrainz release group ID",
  "status:ID исполнителя MusicBrainz": "MusicBrainz artist ID",
  "status:ID исполнителя альбома MusicBrainz": "MusicBrainz album artist ID",

  // Журнал (journalLabels.ts)
  "status:Загрузка": "Download",
  "status:Решение": "Decision",
  "status:Входящие": "Incoming",
  "status:Разбор папки": "Folder run",
  "status:Прогон": "Run",
  "status:Перемещён": "Moved",
  "status:Теги": "Tags",
  "status:Обложка в папке": "Cover file",
  "status:Фото исполнителя": "Artist image",
  "status:Новая папка": "New folder",
  "status:Удалена пустая папка": "Empty folder removed",
  "status:Вернётся файлов: {moves}, теги: {tags}, обложки: {covers}, папки: {dirs}.":
    "Files will come back: {moves}, tags: {tags}, covers: {covers}, folders: {dirs}.",
  "status:Не получится: {errors}.": "Will fail: {errors}.",

  // Откат прогона (undo.ts)
  "Отменить": "Undo",
  "Отменено: файлы вернулись на прежние места": "Undone: the files are back where they were",
  "Не удалось отменить": "Could not undo",

  // Экран «Организация» (OrganizePage.tsx)
  "Организация": "Organize",
  "Спорные релизы, входящие, разбор папок и журнал с откатом.":
    "Uncertain releases, Incoming, folder runs, and a journal with rollback.",
  "Требует решения": "Needs a decision",
  "Входящие": "Incoming",
  "Разбор папки": "Folder run",
  "Журнал": "Journal",

  // План разбора (RunPlan.tsx)
  "Не удалось применить выбор": "Could not apply the choice",
  "Применено: {groups}, перемещено {files}": "Applied: {groups}, moved {files}",
  "Пропущено: {groups}, файлов уже нет на месте": "Skipped: {groups}: the files are no longer in place",
  "Применение прервано, остальное осталось как было": "Apply was interrupted; the rest is unchanged",
  "Не удалось применить план": "Could not apply the plan",
  "Статус": "Status",
  "Все: {count}": "All: {count}",
  "Все {count}": "All {count}",
  "Поиск в плане": "Search the plan",
  "Группа или папка": "Group or folder",
  "Показать ещё": "Show more",
  "Группы появятся по мере разбора": "Groups will appear as the run progresses",
  "В этом фильтре групп не осталось": "No groups left in this filter",
  "Ничего не нашлось": "Nothing found",
  "Выбрано: {groups}. Переедет файлов: {moved}, теги: {tagged}, обложки: {covers}":
    "Selected: {groups}. Files to move: {moved}, tags: {tagged}, covers: {covers}",
  "Ничего не выбрано": "Nothing selected",
  ". Применить можно, когда разбор закончится": ". You can apply once the run finishes",
  "Применить выбранное ({count})": "Apply selected ({count})",
  "Применить план?": "Apply the plan?",
  "Групп: {groups}. Переедет файлов: {moved}, теги изменятся у {tagged}, обложки получат {covers}. Отменить можно из тоста или в журнале.":
    "Groups: {groups}. Files to move: {moved}, tags to change: {tagged}, covers to add: {covers}. You can undo from the toast or in the Journal.",
  "Не применять": "Do not apply",
  "Применить": "Apply",

  // Решение по группе разбора (RunDecisionDialog.tsx)
  "Спорная группа": "Uncertain group",
  "Релиз не найден: укажите его ссылкой MusicBrainz или примите файлы как есть. ":
    "Release not found: provide a MusicBrainz link or accept the files as is. ",
  "Выбор попадёт в план; файлы изменятся, только когда вы примените план.":
    "The choice goes into the plan; files change only when you apply it.",
  "Или ссылка на релиз MusicBrainz": "Or a MusicBrainz release link",
  "Ссылка на релиз MusicBrainz": "MusicBrainz release link",
  "Указать": "Specify",
  "Пропустить": "Skip",
  "Нужны исполнитель и название у каждого файла": "Each file needs an artist and a title",
  "Принять как есть": "Accept as is",
  "Выбрать «{title}»": "Choose “{title}”",

  // Диалог релиза (ReleaseDialog.tsx)
  "Указать релиз": "Specify release",
  "Ссылка или ID релиза": "Release link or ID",
  "Нужна ссылка на релиз: musicbrainz.org/release/..., а не на исполнителя или запись":
    "A release link is required: musicbrainz.org/release/..., not an artist or recording page",
  "Откройте релиз на musicbrainz.org и скопируйте адрес страницы": "Open the release on musicbrainz.org and copy the page address",
  "Отмена": "Cancel",

  // Карточка кандидата (CandidateCard.tsx)
  "Открыть в MusicBrainz": "Open in MusicBrainz",

  // Панель решения (DecisionPanel.tsx)
  "Не удалось применить решение": "Could not apply the decision",
  "«{title}» в библиотеке как «{release}»": "“{title}” in the library as “{release}”",
  "«{title}» пропущено и запомнено: файлы остались во входящих": "“{title}” skipped and remembered: the files stay in Incoming",
  "{count} во входящих": "{count} in Incoming",
  "Показать в проводнике": "Show in File Explorer",
  "Файлы": "Files",
  "Кандидаты": "Candidates",
  "Кандидатов нет: укажите релиз вручную или пропустите группу.":
    "No candidates: specify the release manually or skip the group.",
  "Сопоставление с «{title}»": "Mapping to “{title}”",
  "Указать релиз...": "Specify release...",
  "кандидат": "candidate",
  "группы": "groups",
  "Релиз для «{title}»: файлы лягут по его трекам и тегам.":
    "Release for “{title}”: the files will follow its tracks and tags.",
  "«{title}» в библиотеке по указанному релизу": "“{title}” in the library for the specified release",
  "Разбираю группу": "Analyzing the group",

  // Скор совпадения (ScoreBadge.tsx)
  "Совпадение {percent}, {verdict}: разбивка": "Match {percent}, {verdict}: breakdown",
  "надёжно": "confident",
  "спорно": "uncertain",
  "слабо": "weak",
  "Из чего сложился скор": "Score breakdown",
  "Разбивки нет: релиз указан вручную": "No breakdown: the release was entered manually",
}
