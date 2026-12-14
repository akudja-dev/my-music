import { ArrowLeft } from "lucide-react"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Button } from "@/components/ui/button"
import { useT } from "@/i18n/useT"
import { BatchPreview } from "./BatchPreview"
import { ClipboardHint } from "./ClipboardHint"
import { LinkInput } from "./LinkInput"
import { ProbeView } from "./ProbeView"
import { RecentDownloads } from "./RecentDownloads"
import { SearchResults } from "./SearchResults"
import { SourceChips } from "./SourceChips"
import { type DownloadView, currentView, useDownload } from "./store"

/** Экран «Загрузка»: поле ссылки и запроса, затем поиск, превью или пакет ссылок. */
export function DownloadPage() {
  const view = useDownload(currentView)
  return (
    <Page width={view.kind === "home" ? "default" : "wide"}>
      {view.kind === "home" ? <HomeView /> : <FlowView view={view} />}
    </Page>
  )
}

function HomeView() {
  const t = useT()
  return (
    <div className="animate-rise-in">
      <PageHeader
        title={t("Загрузка")}
        description={t("Вставьте ссылку или найдите трек: превью, формат и аккуратный файл в библиотеке.")}
      />
      <LinkInput autoFocus />
      <ClipboardHint />
      <SourceChips />
      <RecentDownloads />
    </div>
  )
}

function FlowView({ view }: { view: Exclude<DownloadView, { kind: "home" }> }) {
  const back = useDownload((state) => state.back)
  const t = useT()
  return (
    <div>
      <div className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="icon" aria-label={t("Назад")} title={t("Назад")} onClick={back}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <LinkInput compact />
        </div>
      </div>
      {view.kind === "search" && <SearchResults query={view.query} />}
      {view.kind === "preview" && <ProbeView key={view.url} url={view.url} />}
      {view.kind === "batch" && <BatchPreview key={view.urls.join(" ")} urls={view.urls} dropped={view.dropped} />}
    </div>
  )
}
