/**
 * Английские переводы подписей загрузки: исход, прогноз, дубли, шаги панели.
 * Ключ - русская строка из интерфейса.
 */
export const downloadLogic: Record<string, string> = {
  "аудио": "audio",
  "исходного потока": "the source stream",
  "{stream}, без перекодирования": "{stream}, no re-encoding",
  "Лучший аудиопоток без перекодирования": "Best audio stream with no re-encoding",
  "FLAC без потерь": "FLAC lossless",
  "{target}, перекодирование из {source}, качество не вырастет":
    "{target}, re-encoding from {source}, quality will not improve",
  "Входящие": "Inbox",
  "автоорганизация": "auto-organize",
  "Надёжное совпадение": "Confident match",
  "Файл сразу ляжет в библиотеку": "The file goes straight into your library",
  "Спорное совпадение": "Uncertain match",
  "После загрузки попросим выбрать релиз": "We will ask you to pick a release after download",
  "Не опознано": "Not recognized",
  "Файл останется во «Входящих» с аккуратным именем": "The file stays in Inbox with a tidy name",
  "Уже есть": "Already in library",
  "Похоже, есть": "Possible duplicate",
  "В медиатеке: {path}": "In your library: {path}",
}
