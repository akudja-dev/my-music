import { Settings } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function SettingsPage() {
  return (
    <Page>
      <PageHeader
        title="Настройки"
        description="Библиотека, загрузка, организация, ключи, инструменты и оформление."
      />
      <EmptyState icon={Settings} title="Разделы настроек появятся здесь" />
    </Page>
  )
}
