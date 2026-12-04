import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'

import { type AdminTrackDetail, adminTrackDetailQuery, TrackAudio } from '@/entities/track'
import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { formatDateTime, formatDuration } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'
import { PageTrail } from '@/shared/ui/page-trail'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

/** 적재된 곡 하나의 정보, 음원, 버전 목록 (BE docs/API.md 4.12절) */
export function AdminTrackPage() {
  const { trackId = '' } = useParams()
  const track = useQuery(adminTrackDetailQuery(trackId))
  const title = track.data?.title ?? trackId
  useDocumentTitle(`${title} · 관리자`)

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageTrail
          items={[
            { label: '관리자', to: adminRoutes.home },
            { label: '적재된 음악', to: adminRoutes.tracks() },
            { label: title },
          ]}
        />
        <h1 className="font-display text-3xl leading-tight wrap-anywhere md:text-4xl">{title}</h1>
      </div>

      {track.isPending ? (
        <p role="status">곡 정보를 불러오는 중입니다.</p>
      ) : track.isError ? (
        <ErrorState
          error={track.error}
          titles={{ notFound: '곡을 찾을 수 없습니다', failed: '곡 정보를 불러오지 못했습니다' }}
          onRetry={() => void track.refetch()}
          action={
            <Button asChild variant="link">
              <Link to={adminRoutes.tracks()}>적재된 음악 목록으로</Link>
            </Button>
          }
        />
      ) : (
        <TrackContent
          track={track.data}
          onReload={() => void track.refetch()}
          isReloading={track.isFetching}
        />
      )}
    </div>
  )
}

function TrackContent({
  track,
  onReload,
  isReloading,
}: {
  track: AdminTrackDetail
  onReload: () => void
  isReloading: boolean
}) {
  return (
    <>
      <section className="space-y-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <dt className="text-muted-foreground">곡 ID</dt>
          <dd className="wrap-anywhere">{track.id}</dd>
          <dt className="text-muted-foreground">아티스트</dt>
          <dd className="wrap-anywhere">{track.artist}</dd>
          <dt className="text-muted-foreground">길이</dt>
          <dd className="tabular-nums">{formatDuration(track.duration_ms)}</dd>
          <dt className="text-muted-foreground">라이선스</dt>
          <dd className="wrap-anywhere">{track.license}</dd>
          <dt className="text-muted-foreground">저작자 표기</dt>
          <dd className="wrap-anywhere">{track.attribution}</dd>
          <dt className="text-muted-foreground">저장소 키</dt>
          <dd className="wrap-anywhere">{track.storage_key}</dd>
          <dt className="text-muted-foreground">검색</dt>
          <dd>
            {track.is_excluded ? (
              <span className="font-medium text-destructive">
                제외됨 · 구간이 있어도 검색에 나오지 않습니다
              </span>
            ) : (
              '쓰임'
            )}
          </dd>
          <dt className="text-muted-foreground">처음 적재</dt>
          <dd className="tabular-nums">
            <time dateTime={track.created_at}>{formatDateTime(track.created_at)}</time>
          </dd>
          <dt className="text-muted-foreground">마지막 적재</dt>
          <dd className="tabular-nums">
            <time dateTime={track.updated_at}>{formatDateTime(track.updated_at)}</time>
          </dd>
        </dl>
        <p className="text-sm text-muted-foreground">
          곡 정보는 마지막으로 적재한 값입니다. 옛 버전을 볼 때도 같습니다.
        </p>
      </section>

      <section aria-labelledby="audio-title" className="space-y-4">
        <h2 id="audio-title" className="font-display text-xl">
          음원
        </h2>
        <TrackAudio
          key={track.audio_url}
          src={track.audio_url}
          label={`${track.title} 음원`}
          onReload={onReload}
          isReloading={isReloading}
        />
        <p className="text-sm text-muted-foreground">
          음원은 버전과 관계없이 곡마다 하나입니다. 구간은 버전을 골라 들어 볼 수 있습니다.
        </p>
      </section>

      <section aria-labelledby="versions-title" className="space-y-4">
        <h2 id="versions-title" className="font-display text-xl">
          버전
        </h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>버전</TableHead>
              <TableHead>검색에</TableHead>
              <TableHead className="text-end">구간</TableHead>
              <TableHead>적재한 시각</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {track.versions.map((v) => (
              <TableRow key={v.version_no}>
                <TableCell>
                  <Link
                    to={adminRoutes.trackVersion(track.id, v.version_no)}
                    className="font-medium"
                  >
                    버전 {v.version_no}
                  </Link>
                </TableCell>
                <TableCell>
                  {v.is_current ? (
                    <span className="font-medium text-brand-ink">쓰임 (최신)</span>
                  ) : (
                    <span className="text-muted-foreground">쓰이지 않음</span>
                  )}
                </TableCell>
                <TableCell className="text-end whitespace-nowrap tabular-nums">
                  {v.segment_count === 0 ? (
                    <span className="font-medium text-destructive">0 · 구간 없음</span>
                  ) : (
                    v.segment_count
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  <time dateTime={v.created_at}>{formatDateTime(v.created_at)}</time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </>
  )
}
