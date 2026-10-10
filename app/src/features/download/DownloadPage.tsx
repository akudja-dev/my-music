import { ArrowDownToLine } from "lucide-react"
import { EmptyState } from "@/components/common/EmptyState"
import { Page } from "@/components/common/Page"
import { PageHeader } from "@/components/common/PageHeader"

export function DownloadPage() {
  return (
    <Page>
      <PageHeader
        title="Загрузка"
        description="Вставьте ссылку или найдите трек: превью, формат и аккуратный файл в библиотеке."
      />
      <EmptyState icon={ArrowDownToLine} title="Здесь появится поле ссылки и поиск" />
    </Page>
  )
}
