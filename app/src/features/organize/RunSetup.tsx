import { Folder, FolderOpen, Inbox, Library, type LucideIcon, Play } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { useSettings } from "@/api/queries"
import type { RunMode, RunSettings } from "@/api/runs"
import { SettingRow } from "@/components/common/SettingRow"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/useT"
import { pickFolder } from "@/lib/platform"
import { cn } from "@/lib/utils"
import { useNavigation } from "@/stores/navigation"
import { joinPath } from "./runLabels"

type Target = "library" | "inbox" | "folder"

const MODES: readonly { value: RunMode; label: string; description: string }[] = [
  { value: "normal", label: "Обычный", description: "Теги, названия и отпечатки: опознание по всему, что есть" },
  { value: "fingerprint_only", label: "Только отпечаток", description: "Звук важнее тегов: для файлов с неверными тегами" },
  { value: "rename_only", label: "Только имена", description: "Без сети: аккуратные имена и папки по текущим тегам" },
]

const SELECTED = "px-3 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"

interface RunSetupProps {
  pending: boolean
  onStart: (settings: RunSettings) => void
}

/** Настройка разбора: что разбирать, режим, источники. Сначала только анализ: файлы не трогаются. */
export function RunSetup({ pending, onStart }: RunSetupProps) {
  const t = useT()
  const settings = useSettings().data
  const navigate = useNavigation((state) => state.navigate)
  const root = settings?.library.root ?? null
  const inbox = root ? joinPath(root, settings?.library.inbox_name ?? "_inbox") : null
  // Разобранное едет в медиатеку, если она задана: разбирать целиком тогда её.
  const collection = settings?.library.collection ?? null
  const library = root ? (collection ?? root) : null
  const [target, setTarget] = useState<Target>(root ? "library" : "folder")
  const [folder, setFolder] = useState<string | null>(null)
  const [mode, setMode] = useState<RunMode>("normal")
  const [covers, setCovers] = useState(true)
  const [lastfm, setLastfm] = useState(settings?.organize.use_lastfm ?? true)
  const [fingerprint, setFingerprint] = useState(settings?.organize.use_fingerprint ?? true)
  const ids = { covers: useId(), lastfm: useId(), fingerprint: useId() }
  const path = target === "library" ? library : target === "inbox" ? inbox : folder
  const offline = mode === "rename_only"
  const description = MODES.find((item) => item.value === mode)?.description

  const choose = async () => {
    const picked = await pickFolder(t("Папка для разбора"), folder ?? library ?? undefined)
    if (picked) {
      setFolder(picked)
      setTarget("folder")
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (path && !pending) {
          onStart({ root: path, mode, covers, lastfm, fingerprint: mode === "fingerprint_only" || fingerprint })
        }
      }}
      className="grid grid-cols-1 gap-6"
    >
      <fieldset className="grid grid-cols-1 gap-2">
        <legend className="mb-2 text-subtitle font-semibold">{t("Что разобрать")}</legend>
        <RadioGroup
          value={target}
          onValueChange={(value) => setTarget(value as Target)}
          className="grid grid-cols-1 gap-2 lg:grid-cols-3"
        >
          <TargetOption
            value="library"
            icon={Library}
            title={collection ? t("Вся медиатека") : t("Вся библиотека")}
            path={library}
            disabled={!library}
          />
          <TargetOption value="inbox" icon={Inbox} title={t("Входящие")} path={inbox} disabled={!root} />
          <TargetOption
            value="folder"
            icon={Folder}
            title={t("Другая папка")}
            path={folder}
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => void choose()}>
                <FolderOpen />
                {t("Выбрать...")}
              </Button>
            }
          />
        </RadioGroup>
        {!root && (
          <p className="text-small text-muted-foreground">
            {t("Библиотека не выбрана.")}{" "}
            <button
              type="button"
              className="font-medium text-primary underline-offset-2 hover:underline"
              onClick={() => navigate("settings", "library")}
            >
              {t("Открыть настройки")}
            </button>
          </p>
        )}
      </fieldset>

      <section aria-labelledby="run-mode" className="grid grid-cols-1 gap-2">
        <h3 id="run-mode" className="text-subtitle font-semibold">
          {t("Режим")}
        </h3>
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          aria-label={t("Режим")}
          value={mode}
          onValueChange={(value) => value && setMode(value as RunMode)}
          className="justify-self-start"
        >
          {MODES.map((item) => (
            <ToggleGroupItem key={item.value} value={item.value} className={SELECTED}>
              {t(item.label)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-small text-muted-foreground">{description ? t(description) : null}</p>
      </section>

      <section aria-labelledby="run-sources" className="grid grid-cols-1 gap-1">
        <h3 id="run-sources" className="mb-1 text-subtitle font-semibold">
          {t("Источники")}
        </h3>
        <SettingRow title={t("Обложки")} description={t("Найти и встроить официальные обложки")} htmlFor={ids.covers}>
          <Switch id={ids.covers} checked={covers} disabled={offline} onCheckedChange={setCovers} />
        </SettingRow>
        <SettingRow
          title={t("Жанры из Last.fm")}
          description={t("Нужен ключ Last.fm в настройках")}
          htmlFor={ids.lastfm}
        >
          <Switch id={ids.lastfm} checked={lastfm} disabled={offline} onCheckedChange={setLastfm} />
        </SettingRow>
        <SettingRow
          title={t("Отпечатки AcoustID")}
          description={t("Опознание по звуку, нужен fpcalc и ключ AcoustID")}
          htmlFor={ids.fingerprint}
        >
          <Switch
            id={ids.fingerprint}
            checked={mode === "fingerprint_only" || fingerprint}
            disabled={offline || mode === "fingerprint_only"}
            onCheckedChange={setFingerprint}
          />
        </SettingRow>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!path || pending}>
          <Play />
          {t("Начать разбор")}
        </Button>
        <p className="text-small text-muted-foreground">
          {t("Сначала только анализ: файлы не тронутся, пока вы не примените план.")}
        </p>
      </div>
    </form>
  )
}

interface TargetOptionProps {
  value: Target
  icon: LucideIcon
  title: string
  path: string | null
  disabled?: boolean
  action?: ReactNode
}

function TargetOption({ value, icon: Icon, title, path, disabled = false, action }: TargetOptionProps) {
  const t = useT()
  const id = useId()
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl border border-border bg-card p-3 transition-colors duration-120 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/6",
        disabled && "opacity-60",
      )}
    >
      <RadioGroupItem id={id} value={value} disabled={disabled} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <label htmlFor={id} className="flex items-center gap-2 font-medium">
          <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {title}
        </label>
        <p className="mt-0.5 truncate font-mono text-caption text-muted-foreground" title={path ?? undefined}>
          {path ?? t("Папка не выбрана")}
        </p>
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  )
}
