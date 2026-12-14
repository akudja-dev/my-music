import { CircleAlert, CircleCheck, LoaderCircle, ShieldCheck, Trash2 } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { usePresets } from "@/api/downloads"
import { useSettings } from "@/api/queries"
import { type YoutubeCheck, useDeletePreset, useYoutubeCheck } from "@/api/settings"
import { type NoticeAction, errorActions } from "@/components/common/ErrorNotice"
import { IconAction } from "@/components/common/IconAction"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/useT"
import { pickFile } from "@/lib/platform"
import { useNavigation } from "@/stores/navigation"
import { CommitInput } from "./CommitInput"
import { BROWSERS, type Browser, CONCURRENCY, TOGGLE, isProxy, isRateLimit } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"
import { errorMessage } from "@/lib/errors"

const NONE = "none"
const FILE = "file"

/** Загрузка: пресет по умолчанию, свои пресеты, параллельность, SponsorBlock, cookies, проверка YouTube, прокси, скорость. */
export function DownloadSection() {
  const t = useT()
  const settings = useSettings().data
  const presets = usePresets().data ?? []
  const { save } = useSaveSettings()
  const removePreset = useDeletePreset()
  const sponsorId = useId()
  const [fileMode, setFileMode] = useState(false)
  if (!settings) return <SectionSkeleton />
  const download = settings.download
  const cookies = download.cookies_file || fileMode ? FILE : (download.cookies_browser ?? NONE)
  const custom = presets.filter((preset) => !preset.builtin)

  const chooseCookies = async () => {
    const picked = await pickFile(t("Файл cookies"), [{ name: "Cookies", extensions: ["txt"] }])
    if (picked) void save({ download: { cookies_browser: null, cookies_file: picked } })
  }

  const deletePreset = (id: string, name: string) => {
    removePreset.mutateAsync(id).then(
      () => toast.success(t("Пресет «{name}» удалён", { name })),
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось удалить пресет"))),
    )
  }

  return (
    <>
      <SettingsGroup title={t("Формат и очередь")}>
        <SettingRow title={t("Пресет по умолчанию")} description={t("С какими опциями открывается новая загрузка")}>
          <Select value={download.preset_id} onValueChange={(id) => void save({ download: { preset_id: id } })}>
            <SelectTrigger aria-label={t("Пресет по умолчанию")} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {presets.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  {preset.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow
          title={t("Свои пресеты")}
          description={
            custom.length
              ? t("Встроенные пресеты удалить нельзя, пресет по умолчанию тоже")
              : t("Свой набор опций сохраняется на экране загрузки кнопкой «Сохранить как пресет»")
          }
        >
          {custom.length > 0 && (
            <ul aria-label={t("Свои пресеты")} className="flex flex-wrap justify-end gap-1.5">
              {custom.map((preset) => (
                <li
                  key={preset.id}
                  className="flex items-center gap-1 rounded-lg border border-border py-0.5 pr-0.5 pl-2.5 text-small"
                >
                  {preset.name}
                  <IconAction
                    label={t("Удалить пресет «{name}»", { name: preset.name })}
                    icon={Trash2}
                    disabled={preset.id === download.preset_id || removePreset.isPending}
                    onClick={() => deletePreset(preset.id, preset.name)}
                  />
                </li>
              ))}
            </ul>
          )}
        </SettingRow>
        <SettingRow
          title={t("Загрузок одновременно")}
          description={t("Больше потоков быстрее, но YouTube охотнее просит подтвердить, что вы не бот")}
        >
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label={t("Загрузок одновременно")}
            value={String(download.concurrency)}
            onValueChange={(value) => {
              if (value) void save({ download: { concurrency: Number(value) } })
            }}
          >
            {CONCURRENCY.map((count) => (
              <ToggleGroupItem key={count} value={String(count)} className={TOGGLE}>
                {count}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
        <SettingRow
          title={t("Вырезать спонсорские вставки")}
          description={t("SponsorBlock убирает рекламу, вступления и концовки из клипов")}
          htmlFor={sponsorId}
        >
          <Switch
            id={sponsorId}
            checked={download.sponsorblock}
            onCheckedChange={(checked) => void save({ download: { sponsorblock: checked } })}
          />
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title={t("Сеть и доступ")}>
        <SettingRow
          title="Cookies"
          description={t("Нужны, когда YouTube просит войти или подтвердить, что вы не бот. Надёжнее всего Firefox")}
        >
          <Select
            value={cookies}
            onValueChange={(value) => {
              if (value === FILE) {
                setFileMode(true)
              } else {
                setFileMode(false)
                void save({ download: { cookies_browser: value === NONE ? null : (value as Browser), cookies_file: null } })
              }
            }}
          >
            <SelectTrigger aria-label={t("Источник cookies")} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("Не использовать")}</SelectItem>
              {BROWSERS.map((browser) => (
                <SelectItem key={browser.value} value={browser.value}>
                  {browser.label}
                </SelectItem>
              ))}
              <SelectItem value={FILE}>{t("Из файла cookies.txt")}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        {cookies === FILE && (
          <SettingRow
            title={t("Файл cookies")}
            description={
              download.cookies_file ? (
                <span className="break-all font-mono text-caption">{download.cookies_file}</span>
              ) : (
                t("Файл не выбран: экспортируйте cookies.txt расширением браузера")
              )
            }
          >
            <Button variant="outline" onClick={() => void chooseCookies()}>
              {t("Выбрать файл...")}
            </Button>
          </SettingRow>
        )}
        <YoutubeCheckRow />
        <SettingRow
          title={t("Прокси")}
          description={
            <>
              <span className="block">
                {t(
                  "Загрузки, поиск и проверки идут через другой сервер: когда видео недоступно в вашей стране или YouTube ограничил ваш адрес.",
                )}
              </span>
              <span className="mt-1 block">
                {t(
                  "Формат: схема://адрес:порт, например socks5://127.0.0.1:1080 или http://proxy.example.com:3128; с логином: http://логин:пароль@адрес:порт. Пустое поле: без прокси.",
                )}
              </span>
            </>
          }
        >
          <CommitInput
            label={t("Прокси")}
            value={download.proxy ?? ""}
            placeholder="socks5://127.0.0.1:1080"
            validate={(text) =>
              text && !isProxy(text) ? t("Адрес со схемой, например socks5://127.0.0.1:1080") : null
            }
            onCommit={(text) => save({ download: { proxy: text || null } })}
          />
        </SettingRow>
        <SettingRow
          title={t("Ограничение скорости")}
          description={
            <>
              <span className="block">
                {t(
                  "Чтобы загрузки не забирали весь канал. Число и единица в байтах в секунду: 500K: 500 КБ/с, 2M: 2 МБ/с, 1.5M тоже можно. Пустое поле: без ограничения.",
                )}
              </span>
              <span className="mt-1 block">
                {t(
                  "Ограничение действует на каждую загрузку отдельно: при трёх загрузках одновременно общая скорость до трёх раз выше.",
                )}
              </span>
            </>
          }
        >
          <CommitInput
            label={t("Ограничение скорости")}
            value={download.rate_limit ?? ""}
            placeholder={t("Без ограничения, например 2M")}
            className="w-48"
            validate={(text) => (text && !isRateLimit(text) ? t("Число и K, M или G, например 2M") : null)}
            onCommit={(text) => save({ download: { rate_limit: text || null } })}
          />
        </SettingRow>
      </SettingsGroup>
    </>
  )
}

/** Проверка доступа: пробует получить звук трека YouTube Music с текущими cookies и прокси. */
function YoutubeCheckRow() {
  const t = useT()
  const check = useYoutubeCheck()
  const navigate = useNavigation((state) => state.navigate)
  const run = () => {
    check.mutateAsync().catch((error: unknown) => toast.error(errorMessage(error, t("Не удалось проверить доступ"))))
  }
  const result = check.data
  const actions = result && !result.ok ? errorActions(result.error?.action ?? null, navigate, run) : []
  return (
    <SettingRow title={t("Доступ к YouTube")} description={<CheckResult result={result} actions={actions} />}>
      <Button variant="outline" disabled={check.isPending} onClick={run}>
        {check.isPending ? <LoaderCircle className="animate-spin" /> : <ShieldCheck />}
        {t("Проверить доступ")}
      </Button>
    </SettingRow>
  )
}

function CheckResult({ result, actions }: { result: YoutubeCheck | undefined; actions: NoticeAction[] }) {
  const t = useT()
  if (!result) return t("Пробует получить звук трека YouTube Music с текущими cookies и прокси")
  if (result.ok) {
    return (
      <span className="flex items-center gap-1.5 text-success">
        <CircleCheck className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {result.title ? t("Доступ есть: {title}", { title: result.title }) : t("Доступ есть")}
      </span>
    )
  }
  return (
    <span className="grid grid-cols-1 gap-1.5">
      <span className="flex items-center gap-1.5 text-destructive">
        <CircleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {result.error?.message ?? t("Доступа нет")}
      </span>
      {actions.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {actions.map((action) => (
            <Button key={action.label} size="sm" variant="outline" onClick={() => void action.run()}>
              {action.label}
            </Button>
          ))}
        </span>
      )}
    </span>
  )
}
