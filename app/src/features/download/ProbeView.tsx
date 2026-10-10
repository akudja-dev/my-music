import { useProbe } from "@/api/downloads"
import { ErrorNotice } from "@/components/common/ErrorNotice"
import { useDelayedFlag } from "@/hooks/useDelayedFlag"
import { PlaylistPreview } from "./PlaylistPreview"
import { PreviewSkeleton } from "./PreviewSkeleton"
import { TrackPreview } from "./TrackPreview"

/** Проба ссылки: скелетон дольше 300 мс, ошибка с действием, превью трека или плейлиста. */
export function ProbeView({ url }: { url: string }) {
  const probe = useProbe(url)
  const slow = useDelayedFlag(probe.isPending, 300)
  if (probe.isPending) return slow ? <PreviewSkeleton /> : null
  if (probe.isError) return <ErrorNotice error={probe.error} onRetry={() => void probe.refetch()} />
  const data = probe.data
  return data.kind === "single" ? (
    <TrackPreview key={data.probe_id} probe={data} />
  ) : (
    <PlaylistPreview key={data.probe_id} probe={data} />
  )
}
