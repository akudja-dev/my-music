import { ListMusic } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function QueuePage() {
  return (
    <Page>
      <PageHeader title="Очередь" description="Активные загрузки и история скачанного." />
      <EmptyState icon={ListMusic} title="Очередь пуста" />
    </Page>
  )
}
