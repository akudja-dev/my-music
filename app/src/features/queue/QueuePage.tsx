import { useActiveJobCount } from "@/api/queries"
import { CountBadge } from "@/components/common/CountBadge"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { ActiveJobs } from "./ActiveJobs"
import { HistoryList } from "./HistoryList"

/** Экран «Очередь»: задания в работе и история скачанного. */
export function QueuePage() {
  const t = useT()
  const tab = useNavigation((state) => state.tabs.queue ?? "active")
  const setTab = useNavigation((state) => state.setTab)
  const active = useActiveJobCount().data ?? 0
  return (
    <Page>
      <PageHeader title={t("Очередь")} description={t("Загрузки в работе и история скачанного.")} />
      <Tabs value={tab} onValueChange={(value) => setTab("queue", value)}>
        <TabsList>
          <TabsTrigger value="active" className="gap-2 px-3">
            {t("Активные")}
            {active > 0 && <CountBadge value={active} />}
          </TabsTrigger>
          <TabsTrigger value="history" className="px-3">
            {t("История")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="active" className="mt-4">
          <ActiveJobs />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <HistoryList />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
