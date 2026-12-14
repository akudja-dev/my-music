/**
 * Английские переводы. Ключ - русская строка из интерфейса.
 * Словари по разделам лежат в `./en/*`: так их можно дополнять, не мешая друг другу.
 */
import { shared } from "./en/shared"
import { core } from "./en/core"
import { common } from "./en/common"
import { downloadUi } from "./en/download-ui"
import { downloadLogic } from "./en/download-logic"
import { organizeCore } from "./en/organize-core"
import { organizeTabs } from "./en/organize-tabs"
import { queuePlayer } from "./en/queue-player"
import { settingsData } from "./en/settings-data"
import { settingsTools } from "./en/settings-tools"

export const en: Record<string, string> = {
  ...shared,
  ...core,
  ...common,
  ...downloadUi,
  ...downloadLogic,
  ...organizeCore,
  ...organizeTabs,
  ...queuePlayer,
  ...settingsData,
  ...settingsTools,
}
