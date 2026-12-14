import { useInbox } from "@/api/organize"
import { useDecisions } from "@/api/queries"
import { CountBadge } from "@/components/common/CountBadge"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useT } from "@/i18n/useT"
import { useNavigation } from "@/stores/navigation"
import { DecisionsTab } from "./DecisionsTab"
import { FolderTab } from "./FolderTab"
import { InboxTab } from "./InboxTab"
import { JournalTab } from "./JournalTab"
import { OrganizerStatus } from "./OrganizerStatus"

/** Экран «Организация»: спорные релизы, входящие, разбор папок и журнал с откатом. */
export function OrganizePage() {
  const t = useT()
  const tab = useNavigation((state) => state.tabs.organize ?? "decisions")
  const setTab = useNavigation((state) => state.setTab)
  const decisions = useDecisions().data?.length ?? 0
  const inbox = useInbox().data?.length ?? 0
  return (
    <Page width="wide">
      <PageHeader
        title={t("Организация")}
        description={t("Спорные релизы, входящие, разбор папок и журнал с откатом.")}
        actions={<OrganizerStatus />}
      />
      <Tabs value={tab} onValueChange={(value) => setTab("organize", value)}>
        <TabsList>
          <TabsTrigger value="decisions" className="gap-2 px-3">
            {t("Требует решения")}
            {decisions > 0 && <CountBadge value={decisions} />}
          </TabsTrigger>
          <TabsTrigger value="inbox" className="gap-2 px-3">
            {t("Входящие")}
            {inbox > 0 && <CountBadge value={inbox} className="bg-muted text-muted-foreground" />}
          </TabsTrigger>
          <TabsTrigger value="runs" className="px-3">
            {t("Разбор папки")}
          </TabsTrigger>
          <TabsTrigger value="journal" className="px-3">
            {t("Журнал")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="decisions" className="mt-4">
          <DecisionsTab />
        </TabsContent>
        <TabsContent value="inbox" className="mt-4">
          <InboxTab />
        </TabsContent>
        <TabsContent value="runs" className="mt-4">
          <FolderTab />
        </TabsContent>
        <TabsContent value="journal" className="mt-4">
          <JournalTab />
        </TabsContent>
      </Tabs>
    </Page>
  )
}
