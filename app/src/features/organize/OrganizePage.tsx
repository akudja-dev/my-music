import { FolderTree } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function OrganizePage() {
  return (
    <Page width="wide">
      <PageHeader
        title="Организация"
        description="Спорные релизы, входящие, разбор папок и журнал с откатом."
      />
      <EmptyState icon={FolderTree} title="Пока нечего решать" />
    </Page>
  )
}
