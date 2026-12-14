/**
 * Английские переводы настроек: разделы страницы, библиотека, загрузка,
 * организация, шаблоны путей, ключи и инструменты (labels.ts).
 * Ключ - русская строка из интерфейса.
 */
export const settingsData: Record<string, string> = {
  // Страница настроек (SettingsPage.tsx)
  "Библиотека, загрузка, организация, ключи, инструменты и оформление.":
    "Library, download, organize, keys, tools and appearance.",
  "Разделы настроек": "Settings sections",
  "О программе": "About",
  "Загружаю настройки": "Loading settings",

  // Инструменты и ключи (labels.ts)
  "JS-рантайм": "JS runtime",
  // Названия программ не переводятся.
  "ffmpeg": "ffmpeg",
  "fpcalc": "fpcalc",
  "Перекодирование в MP3 и M4A, встраивание обложек, нарезка по главам":
    "Transcodes to MP3 and M4A, embeds covers, splits by chapters",
  "Нужен yt-dlp, чтобы получать потоки YouTube": "yt-dlp needs it to get YouTube streams",
  "Отпечатки звука для опознания через AcoustID": "Audio fingerprints for recognition with AcoustID",
  "путь из настроек": "path from settings",
  "установлен приложением": "installed by the app",
  "найден в PATH": "found in PATH",
  "из папки music-tidy": "from the music-tidy folder",
  "Ключ работает": "Key works",
  "Ключ не принят": "Key rejected",
  "Ключ не задан": "No key set",
  "Не удалось проверить": "Could not check",
  "Жанры исполнителей и альбомов": "Artist and album genres",
  "Опознание по звуку, когда тегов нет или они неверные": "Recognition by sound when tags are missing or wrong",

  // Проверка полей и состояние медиатеки (labels.ts)
  "Имя папки не может быть пустым": "Folder name cannot be empty",
  'Без символов \\ / : * ? " < > |': 'No \\ / : * ? " < > | characters',
  "Имя не может кончаться точкой": "Name cannot end with a dot",
  "Нужен полный путь: D:\\Music или \\\\сервер\\папка": "Enter a full path: D:\\Music or \\\\server\\folder",
  "Медиатека не отвечает": "Collection is not responding",
  "Читаю медиатеку": "Scanning the collection",
  "Читаю медиатеку: {done} из {total}": "Scanning the collection: {done} of {total}",
  "В медиатеке {tracks}": "In the collection: {tracks}",
  "В медиатеке {tracks}, проверено {when}": "In the collection: {tracks}, checked {when}",

  // Шаблоны путей (labels.ts, TemplateEditor.tsx)
  "Папка альбома": "Album folder",
  "Куда попадает альбом": "Where the album goes",
  "Файл трека": "Track file",
  "Имя файла в альбоме": "File name inside the album",
  "Файл в многодисковом": "File in a multi-disc album",
  "Когда у альбома несколько дисков": "When the album has several discs",
  "Папка сборника": "Compilation folder",
  "Альбом разных исполнителей": "An album by various artists",
  "Папка синглов": "Singles folder",
  "Треки без альбома": "Tracks without an album",
  "Файл сингла": "Single file",
  "Имя трека без альбома": "Track name without an album",
  "Исполнитель трека": "Track artist",
  "Название трека": "Track title",
  "Номер трека, две цифры": "Track number, two digits",
  "Номер диска": "Disc number",
  "Жанр": "Genre",
  "Лейбл": "Label",
  "Страна релиза": "Release country",
  "Многодисковый альбом": "Multi-disc album",
  "Трек без альбома": "Track without an album",
  "Шаблоны путей сохранены": "Path templates saved",
  "Как music-tidy называет папки и файлы. Поля в фигурных скобках заменяются тегами трека.":
    "How music-tidy names folders and files. Fields in curly braces are replaced with track tags.",
  "Поля для шаблона": "Template fields",
  "Вставить поле:": "Insert field:",
  "Вставить поле: {label}": "Insert field: {label}",
  "Пример": "Example",
  "Пример путей": "Example paths",
  "исправьте ошибку в шаблоне": "fix the error in the template",
  "Стандартные": "Defaults",
  "Отменить изменения": "Discard changes",
  "Сохранить шаблоны": "Save templates",

  // Библиотека (LibrarySection.tsx)
  "Папки": "Folders",
  "Папка библиотеки сохранена": "Library folder saved",
  "Не выбрана: загрузки ждут во входящих, а организация недоступна":
    "Not set: downloads wait in Incoming and organize is unavailable",
  "Папка входящих": "Incoming folder",
  "Новые загрузки ждут здесь: {path}": "New downloads wait here: {path}",
  "Новые загрузки ждут здесь, пока их не разберут": "New downloads wait here until they are organized",

  // Медиатека (CollectionSetting.tsx)
  "Медиатека": "Collection",
  "Медиатека сохранена": "Collection saved",
  "Медиатека отключена": "Collection disabled",
  "Папка медиатеки": "Collection folder",
  "\\\\сервер\\папка": "\\\\server\\folder",
  "Разобранные треки едут сюда, в папку исполнителя, если она уже есть. Перед загрузкой треки сверяются с медиатекой.":
    "Organized tracks go here, into the artist folder when it already exists. Before downloading, tracks are checked against the collection.",
  "Где вы храните музыку, можно сетевую папку. Не задана: разобранное остаётся в папке библиотеки, дубли не ищутся.":
    "Where you keep your music; a network folder works too. Not set: organized tracks stay in the library folder and duplicates are not looked up.",
  "Выбрать папку медиатеки": "Choose collection folder",
  "Перечитать медиатеку": "Rescan the collection",

  // Загрузка (DownloadSection.tsx)
  "Файл cookies": "Cookies file",
  'Пресет «{name}» удалён': 'Preset "{name}" deleted',
  "Не удалось удалить пресет": "Could not delete the preset",
  "Формат и очередь": "Format and queue",
  "Пресет по умолчанию": "Default preset",
  "С какими опциями открывается новая загрузка": "Which options a new download opens with",
  "Свои пресеты": "Custom presets",
  "Встроенные пресеты удалить нельзя, пресет по умолчанию тоже":
    "Built-in presets cannot be deleted, and neither can the default preset",
  "Свой набор опций сохраняется на экране загрузки кнопкой «Сохранить как пресет»":
    'Save your own set of options on the download screen with the "Save as preset" button',
  'Удалить пресет «{name}»': 'Delete preset "{name}"',
  "Загрузок одновременно": "Concurrent downloads",
  "Больше потоков быстрее, но YouTube охотнее просит подтвердить, что вы не бот":
    "More streams are faster, but YouTube is more likely to ask you to prove you are not a bot",
  "Вырезать спонсорские вставки": "Cut out sponsor segments",
  "SponsorBlock убирает рекламу, вступления и концовки из клипов":
    "SponsorBlock removes ads, intros and outros from clips",
  "Сеть и доступ": "Network and access",
  "Нужны, когда YouTube просит войти или подтвердить, что вы не бот. Надёжнее всего Firefox":
    "Needed when YouTube asks you to sign in or prove you are not a bot. Firefox is the most reliable source",
  "Источник cookies": "Cookies source",
  "Не использовать": "Don't use",
  "Из файла cookies.txt": "From a cookies.txt file",
  "Файл не выбран: экспортируйте cookies.txt расширением браузера":
    "No file selected: export cookies.txt with a browser extension",
  "Выбрать файл...": "Choose file...",
  "Доступ к YouTube": "YouTube access",
  "Проверить доступ": "Check access",
  "Пробует получить звук трека YouTube Music с текущими cookies и прокси":
    "Tries to fetch a YouTube Music track stream with the current cookies and proxy",
  "Доступ есть": "Access works",
  "Доступ есть: {title}": "Access works: {title}",
  "Доступа нет": "No access",
  "Не удалось проверить доступ": "Could not check access",
  "Прокси": "Proxy",
  "Загрузки, поиск и проверки идут через другой сервер: когда видео недоступно в вашей стране или YouTube ограничил ваш адрес.":
    "Downloads, search and checks go through another server: when a video is unavailable in your country or YouTube has limited your address.",
  "Формат: схема://адрес:порт, например socks5://127.0.0.1:1080 или http://proxy.example.com:3128; с логином: http://логин:пароль@адрес:порт. Пустое поле: без прокси.":
    "Format: scheme://host:port, for example socks5://127.0.0.1:1080 or http://proxy.example.com:3128; with a login: http://login:password@host:port. Empty field: no proxy.",
  "Адрес со схемой, например socks5://127.0.0.1:1080":
    "An address with a scheme, for example socks5://127.0.0.1:1080",
  "Ограничение скорости": "Rate limit",
  "Чтобы загрузки не забирали весь канал. Число и единица в байтах в секунду: 500K: 500 КБ/с, 2M: 2 МБ/с, 1.5M тоже можно. Пустое поле: без ограничения.":
    "So that downloads do not use all of your bandwidth. A number and a unit in bytes per second: 500K: 500 KB/s, 2M: 2 MB/s, 1.5M works too. Empty field: no limit.",
  "Ограничение действует на каждую загрузку отдельно: при трёх загрузках одновременно общая скорость до трёх раз выше.":
    "The limit applies to each download separately: with three concurrent downloads the total speed is up to three times higher.",
  "Без ограничения, например 2M": "No limit, for example 2M",
  "Число и K, M или G, например 2M": "A number and K, M or G, for example 2M",

  // Организация (OrganizeSection.tsx)
  "нет ключа AcoustID": "no AcoustID key",
  "нет fpcalc": "no fpcalc",
  " и ": " and ",
  "Сейчас недоступно: {gaps}": "Currently unavailable: {gaps}",
  "Забыто: {count}": "Forgotten: {count}",
  "Запомненных решений не было": "No remembered decisions",
  "Не удалось забыть решения": "Could not forget the decisions",
  "После загрузки": "After download",
  "Организовать автоматически": "Organize automatically",
  "Опознанное сразу уезжает в библиотеку, спорное ждёт решения":
    "Recognized files go straight to the library, debatable ones wait for a decision",
  "Встраивать обложки": "Embed covers",
  "Обложка релиза внутри каждого файла": "The release cover inside every file",
  "cover.jpg в папке альбома": "cover.jpg in the album folder",
  "Для плееров, которые берут обложку из папки": "For players that take the cover from the folder",
  "Фото исполнителя": "Artist photo",
  "artist.jpg в папке исполнителя": "artist.jpg in the artist folder",
  "Фото исполнителя в файлах": "Artist photo in files",
  "Внутрь каждого трека рядом с обложкой, картинкой с типом «исполнитель». Его показывают foobar2000, MusicBee и Mp3tag; телефоны и большинство плееров показывают только обложку. Файл станет больше примерно на 100 КБ, в M4A фото не встраивается.":
    'Into every track next to the cover, as a picture of type "artist". foobar2000, MusicBee and Mp3tag show it; phones and most players show only the cover. The file grows by about 100 KB; M4A does not embed the photo.',
  "Минимальный размер": "Minimum size",
  "Обложки меньше этой стороны в пикселях не берутся":
    "Covers smaller than this side in pixels are not taken",
  "Минимальный размер обложки": "Minimum cover size",
  "Максимальный размер": "Maximum size",
  "Большие обложки уменьшаются до этой стороны": "Large covers are scaled down to this size",
  "Максимальный размер обложки": "Maximum cover size",
  "Официальные обложки точного издания. Хранятся на archive.org: если он не открывается в вашей сети (так бывает через VPN), выключите, и обложки сразу возьмутся из Deezer и iTunes.":
    "Official covers of the exact release. They are hosted on archive.org: if it does not open on your network (this happens over VPN), turn this off and covers will come from Deezer and iTunes instead.",
  "Нужен ключ Last.fm.": "A Last.fm key is needed.",
  "Задать ключ": "Set key",
  "Установить fpcalc": "Install fpcalc",
  "Почта для MusicBrainz": "Email for MusicBrainz",
  "MusicBrainz просит контакт в запросах; без неё используется общий адрес":
    "MusicBrainz asks for a contact in requests; without one a shared address is used",
  "Почта вида name@example.com": "An email like name@example.com",
  "Запомненные решения": "Remembered decisions",
  "Забыть выбор и пропуски": "Forget choices and skips",
  "music-tidy снова спросит о группах, по которым вы уже выбрали релиз или нажали «Пропустить»":
    'music-tidy will ask again about groups where you already picked a release or pressed "Skip"',
  "Забыть...": "Forget...",
  "Забыть запомненные решения?": "Forget remembered decisions?",
  "Файлы останутся на местах. При следующей организации music-tidy снова спросит о спорных группах.":
    "Files stay where they are. The next time you organize, music-tidy will ask again about debatable groups.",
  "Не забывать": "Keep",
  "Забыть": "Forget",
  "Применять сразу": "Apply right away",
  "Совпадение от {percent}: файлы сразу уезжают в библиотеку":
    "From a {percent} match: files go straight into your library",
  "Спрашивать": "Ask",
  "От {ask} до {auto} группа ждёт решения; ниже файлы остаются во входящих":
    "From {ask} to {auto} a group waits for a decision; below that, files stay in Incoming",

  // Импорт ключей из .env (EnvImport.tsx)
  "Импортировано ключей: {count}": "Imported keys: {count}",
  "В файле нет ключей Last.fm и AcoustID": "The file has no Last.fm or AcoustID keys",
  "Не удалось импортировать ключи": "Could not import the keys",
  "Файл .env": ".env file",
  "Все файлы": "All files",
  "Импорт из .env": "Import from .env",
  "Найден файл": "Found file",
  "Файл .env с LASTFM_API_KEY и ACOUSTID_API_KEY, например от music-tidy":
    "A .env file with LASTFM_API_KEY and ACOUSTID_API_KEY, for example from music-tidy",
  "Импортировать": "Import",

  // Сохранение настроек (useSaveSettings.ts)
  "Не удалось сохранить настройку": "Could not save the setting",
}
