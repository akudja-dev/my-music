import { Eraser } from "lucide-react"
import { useId, useState } from "react"
import { toast } from "sonner"
import { useSettings } from "@/api/queries"
import { useClearChoices, useSecretsStatus, useTools } from "@/api/settings"
import { SettingRow } from "@/components/common/SettingRow"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Slider } from "@/components/ui/slider"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useT } from "@/i18n/useT"
import { errorMessage } from "@/lib/errors"
import { countLabel, formatPercent } from "@/lib/format"
import { useNavigation } from "@/stores/navigation"
import { CommitInput } from "./CommitInput"
import { CHOICES, MAX_COVER_SIZES, MIN_COVER_SIZES, TOGGLE, isEmail } from "./labels"
import { SectionSkeleton, SettingsGroup } from "./SettingsGroup"
import { useSaveSettings } from "./useSaveSettings"

/** Организация: автоорганизация, пороги, обложки, источники, запомненные решения. */
export function OrganizeSection() {
  const t = useT()
  const settings = useSettings().data
  const secrets = useSecretsStatus().data
  const tools = useTools().data
  const { save } = useSaveSettings()
  const clear = useClearChoices()
  const navigate = useNavigation((state) => state.navigate)
  const ids = {
    auto: useId(),
    embed: useId(),
    coverFile: useId(),
    artist: useId(),
    artistArt: useId(),
    archive: useId(),
    lastfm: useId(),
    fingerprint: useId(),
  }
  const [confirming, setConfirming] = useState(false)
  if (!settings) return <SectionSkeleton />
  const organize = settings.organize
  const fpcalc = tools?.tools.find((tool) => tool.name === "fpcalc")
  const noAcoustid = secrets !== undefined && !secrets.acoustid_api_key
  const noFpcalc = fpcalc !== undefined && !fpcalc.found
  const gaps = [noAcoustid && t("нет ключа AcoustID"), noFpcalc && t("нет fpcalc")].filter(Boolean)

  const forget = () => {
    clear.mutateAsync().then(
      (result) => {
        setConfirming(false)
        toast.success(
          result.removed ? t("Забыто: {count}", { count: countLabel(result.removed, CHOICES) }) : t("Запомненных решений не было"),
        )
      },
      (error: unknown) => toast.error(errorMessage(error, t("Не удалось забыть решения"))),
    )
  }

  return (
    <>
      <SettingsGroup title={t("После загрузки")}>
        <SettingRow
          title={t("Организовать автоматически")}
          description={t("Опознанное сразу уезжает в библиотеку, спорное ждёт решения")}
          htmlFor={ids.auto}
        >
          <Switch
            id={ids.auto}
            checked={organize.auto_organize}
            onCheckedChange={(checked) => void save({ organize: { auto_organize: checked } })}
          />
        </SettingRow>
        <Thresholds
          autoAccept={organize.auto_accept}
          askBelow={organize.ask_below}
          onCommit={(patch) => void save({ organize: patch })}
        />
      </SettingsGroup>
      <SettingsGroup title={t("Обложки")}>
        <SettingRow title={t("Встраивать обложки")} description={t("Обложка релиза внутри каждого файла")} htmlFor={ids.embed}>
          <Switch
            id={ids.embed}
            checked={organize.embed_covers}
            onCheckedChange={(checked) => void save({ organize: { embed_covers: checked } })}
          />
        </SettingRow>
        <SettingRow
          title={t("cover.jpg в папке альбома")}
          description={t("Для плееров, которые берут обложку из папки")}
          htmlFor={ids.coverFile}
        >
          <Switch
            id={ids.coverFile}
            checked={organize.save_cover_file}
            onCheckedChange={(checked) => void save({ organize: { save_cover_file: checked } })}
          />
        </SettingRow>
        <SettingRow title={t("Фото исполнителя")} description={t("artist.jpg в папке исполнителя")} htmlFor={ids.artist}>
          <Switch
            id={ids.artist}
            checked={organize.artist_image}
            onCheckedChange={(checked) => void save({ organize: { artist_image: checked } })}
          />
        </SettingRow>
        <SettingRow
          title={t("Фото исполнителя в файлах")}
          htmlFor={ids.artistArt}
          description={t(
            "Внутрь каждого трека рядом с обложкой, картинкой с типом «исполнитель». Его показывают foobar2000, MusicBee и Mp3tag; телефоны и большинство плееров показывают только обложку. Файл станет больше примерно на 100 КБ, в M4A фото не встраивается.",
          )}
        >
          <Switch
            id={ids.artistArt}
            checked={organize.embed_artist_image}
            onCheckedChange={(checked) => void save({ organize: { embed_artist_image: checked } })}
          />
        </SettingRow>
        <SettingRow title={t("Минимальный размер")} description={t("Обложки меньше этой стороны в пикселях не берутся")}>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label={t("Минимальный размер обложки")}
            value={String(organize.cover_min_size)}
            onValueChange={(value) => {
              if (value) void save({ organize: { cover_min_size: Number(value) } })
            }}
          >
            {MIN_COVER_SIZES.map((size) => (
              <ToggleGroupItem key={size} value={String(size)} disabled={size > organize.cover_max_size} className={TOGGLE}>
                {size}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
        <SettingRow title={t("Максимальный размер")} description={t("Большие обложки уменьшаются до этой стороны")}>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            aria-label={t("Максимальный размер обложки")}
            value={String(organize.cover_max_size)}
            onValueChange={(value) => {
              if (value) void save({ organize: { cover_max_size: Number(value) } })
            }}
          >
            {MAX_COVER_SIZES.map((size) => (
              <ToggleGroupItem key={size} value={String(size)} disabled={size < organize.cover_min_size} className={TOGGLE}>
                {size}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title={t("Источники")}>
        <SettingRow
          title="Cover Art Archive"
          htmlFor={ids.archive}
          description={t(
            "Официальные обложки точного издания. Хранятся на archive.org: если он не открывается в вашей сети (так бывает через VPN), выключите, и обложки сразу возьмутся из Deezer и iTunes.",
          )}
        >
          <Switch
            id={ids.archive}
            checked={organize.cover_art_archive}
            onCheckedChange={(checked) => void save({ organize: { cover_art_archive: checked } })}
          />
        </SettingRow>
        <SettingRow
          title={t("Жанры из Last.fm")}
          htmlFor={ids.lastfm}
          description={
            secrets && !secrets.lastfm_api_key ? (
              <>
                {t("Нужен ключ Last.fm.")}{" "}
                <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("settings", "keys")}>
                  {t("Задать ключ")}
                </Button>
              </>
            ) : (
              t("Жанры исполнителей и альбомов")
            )
          }
        >
          <Switch
            id={ids.lastfm}
            checked={organize.use_lastfm}
            onCheckedChange={(checked) => void save({ organize: { use_lastfm: checked } })}
          />
        </SettingRow>
        <SettingRow
          title={t("Отпечатки AcoustID")}
          htmlFor={ids.fingerprint}
          description={
            gaps.length ? (
              <>
                {t("Сейчас недоступно: {gaps}", { gaps: gaps.join(t(" и ")) })}.{" "}
                {noAcoustid && (
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("settings", "keys")}>
                    {t("Задать ключ")}
                  </Button>
                )}{" "}
                {noFpcalc && (
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => navigate("settings", "tools")}>
                    {t("Установить fpcalc")}
                  </Button>
                )}
              </>
            ) : (
              t("Опознание по звуку, когда тегов нет или они неверные")
            )
          }
        >
          <Switch
            id={ids.fingerprint}
            checked={organize.use_fingerprint}
            onCheckedChange={(checked) => void save({ organize: { use_fingerprint: checked } })}
          />
        </SettingRow>
        <SettingRow title={t("Почта для MusicBrainz")} description={t("MusicBrainz просит контакт в запросах; без неё используется общий адрес")}>
          <CommitInput
            label={t("Почта для MusicBrainz")}
            type="email"
            value={organize.contact_email}
            placeholder="name@example.com"
            validate={(text) => (text && !isEmail(text) ? t("Почта вида name@example.com") : null)}
            onCommit={(text) => save({ organize: { contact_email: text } })}
          />
        </SettingRow>
      </SettingsGroup>
      <SettingsGroup title={t("Запомненные решения")}>
        <SettingRow
          title={t("Забыть выбор и пропуски")}
          description={t("music-tidy снова спросит о группах, по которым вы уже выбрали релиз или нажали «Пропустить»")}
        >
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <Eraser />
            {t("Забыть...")}
          </Button>
        </SettingRow>
      </SettingsGroup>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Забыть запомненные решения?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("Файлы останутся на местах. При следующей организации music-tidy снова спросит о спорных группах.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Не забывать")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={clear.isPending}
              onClick={(event) => {
                event.preventDefault()
                forget()
              }}
            >
              {t("Забыть")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

interface ThresholdsProps {
  autoAccept: number
  askBelow: number
  onCommit: (patch: { auto_accept: number; ask_below: number }) => void
}

/** Пороги совпадения: выше первого применяется сразу, между ними ждёт решения. Порядок держится при движении. */
function Thresholds({ autoAccept, askBelow, onCommit }: ThresholdsProps) {
  const t = useT()
  const [values, setValues] = useState({ auto: autoAccept, ask: askBelow })
  const [seen, setSeen] = useState({ autoAccept, askBelow })
  // Сохранённые пороги сменились снаружи: ползунки встают на них.
  if (seen.autoAccept !== autoAccept || seen.askBelow !== askBelow) {
    setSeen({ autoAccept, askBelow })
    setValues({ auto: autoAccept, ask: askBelow })
  }
  const percent = (value: number) => Math.round(value * 100)

  return (
    <>
      <SettingRow
        title={t("Применять сразу")}
        description={t("Совпадение от {percent}: файлы сразу уезжают в библиотеку", {
          percent: formatPercent(values.auto),
        })}
      >
        <Slider
          aria-label={t("Применять сразу")}
          className="w-56"
          min={50}
          max={100}
          step={1}
          value={[percent(values.auto)]}
          onValueChange={([next]) => setValues((current) => ({ auto: next / 100, ask: Math.min(current.ask, next / 100) }))}
          onValueCommit={([next]) => onCommit({ auto_accept: next / 100, ask_below: Math.min(values.ask, next / 100) })}
        />
      </SettingRow>
      <SettingRow
        title={t("Спрашивать")}
        description={t("От {ask} до {auto} группа ждёт решения; ниже файлы остаются во входящих", {
          ask: formatPercent(values.ask),
          auto: formatPercent(values.auto),
        })}
      >
        <Slider
          aria-label={t("Спрашивать")}
          className="w-56"
          min={0}
          max={100}
          step={1}
          value={[percent(values.ask)]}
          onValueChange={([next]) => setValues((current) => ({ auto: Math.max(current.auto, next / 100), ask: next / 100 }))}
          onValueCommit={([next]) => onCommit({ auto_accept: Math.max(values.auto, next / 100), ask_below: next / 100 })}
        />
      </SettingRow>
    </>
  )
}
