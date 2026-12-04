import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'

import {
  adminTrackDetailQuery,
  type AdminTrackSegment,
  type AdminTrackVersionDetail,
  adminTrackVersionQuery,
  TrackAudio,
} from '@/entities/track'
import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { formatDateTime, formatDuration } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'
import { PageTrail } from '@/shared/ui/page-trail'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import { segmentPlaybackAction, segmentStartSeconds } from '../model/segment-playback'

/** 곡의 버전 하나에 저장된 구간과 구간 듣기 (BE docs/API.md 4.12절) */
export function AdminTrackVersionPage() {
  const params = useParams()
  const trackId = params.trackId ?? ''
  const versionNo = Number(params.versionNo)
  // 곡 정보는 위치 표시의 제목과 음원 주소에 쓴다. 음원은 버전과 관계없이 곡마다 하나다.
  const track = useQuery(adminTrackDetailQuery(trackId))
  const version = useQuery(adminTrackVersionQuery(trackId, versionNo))
  const trackTitle = track.data?.title ?? trackId
  const heading = `버전 ${params.versionNo ?? ''}`
  useDocumentTitle(`${trackTitle} ${heading} · 관리자`)

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageTrail
          items={[
            { label: '관리자', to: adminRoutes.home },
            { label: '적재된 음악', to: adminRoutes.tracks() },
            { label: trackTitle, to: adminRoutes.track(trackId) },
            { label: heading },
          ]}
        />
        <h1 className="font-display text-3xl leading-tight md:text-4xl">{heading}</h1>
      </div>

      {version.isPending ? (
        <p role="status">버전 정보를 불러오는 중입니다.</p>
      ) : version.isError ? (
        <ErrorState
          error={version.error}
          titles={{
            notFound: '이 버전을 찾을 수 없습니다',
            failed: '버전 정보를 불러오지 못했습니다',
          }}
          onRetry={() => void version.refetch()}
          action={
            <Button asChild variant="link">
              <Link to={adminRoutes.track(trackId)}>버전 목록으로</Link>
            </Button>
          }
        />
      ) : (
        <VersionContent
          version={version.data}
          audio={
            track.isSuccess
              ? {
                  src: track.data.audio_url,
                  label: `${track.data.title} 음원`,
                  onReload: () => void track.refetch(),
                  isReloading: track.isFetching,
                }
              : null
          }
          audioError={track.isError ? track.error : null}
          onRetryAudio={() => void track.refetch()}
        />
      )}
    </div>
  )
}

type AudioSource = {
  src: string
  label: string
  onReload: () => void
  isReloading: boolean
}

function VersionContent({
  version,
  audio,
  audioError,
  onRetryAudio,
}: {
  version: AdminTrackVersionDetail
  audio: AudioSource | null
  audioError: unknown
  onRetryAudio: () => void
}) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const active = version.segments.find((s) => s.id === activeId) ?? null

  const listen = (segment: AdminTrackSegment) => {
    const element = audioRef.current
    if (!element) return
    if (segment.id === activeId) {
      element.pause() // pause 이벤트에서 구간 듣기를 끝낸다.
      return
    }
    setActiveId(segment.id)
    element.currentTime = segmentStartSeconds(segment)
    element.play().catch(() => setActiveId(null))
  }

  const onTimeUpdate = () => {
    const element = audioRef.current
    // 구간 듣기를 시작하며 옮기는 동안에는 떠나는 위치의 timeupdate가 올 수 있다. 옮기기가 끝난 뒤에 판정한다.
    if (!element || !active || element.seeking) return
    const action = segmentPlaybackAction(active, element.currentTime, 'timeupdate')
    if (action === 'stop') element.pause()
    if (action === 'release') setActiveId(null)
  }

  const onSeeked = () => {
    const element = audioRef.current
    if (!element || !active) return
    if (segmentPlaybackAction(active, element.currentTime, 'seeked') === 'release') {
      setActiveId(null)
    }
  }

  return (
    <>
      <section className="space-y-3">
        <p>
          {version.is_current ? (
            <span className="font-medium text-brand-ink">검색에 쓰이는 최신 버전입니다.</span>
          ) : (
            <span className="text-muted-foreground">옛 버전입니다. 검색에 쓰이지 않습니다.</span>
          )}{' '}
          <span className="text-muted-foreground tabular-nums">
            <time dateTime={version.created_at}>{formatDateTime(version.created_at)}</time>에
            적재했습니다.
          </span>
        </p>
        <dl className="flex flex-wrap gap-x-10 gap-y-3">
          <div className="space-y-1">
            <dt className="text-xs text-muted-foreground">구간</dt>
            <dd className="font-display text-2xl tabular-nums">
              {version.segment_count.toLocaleString('ko-KR')}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="models-title" className="space-y-4">
        <h2 id="models-title" className="font-display text-xl">
          구간 벡터
        </h2>
        {version.embedding_models.length === 0 ? (
          <p
            className={
              version.segment_count === 0 ? 'text-muted-foreground' : 'font-medium text-destructive'
            }
          >
            벡터가 저장된 임베딩 모델이 없습니다.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>임베딩 모델</TableHead>
                <TableHead className="text-end">차원</TableHead>
                <TableHead>벡터가 있는 구간</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {version.embedding_models.map((model) => (
                <TableRow key={model.name}>
                  <TableCell className="font-medium wrap-anywhere">{model.name}</TableCell>
                  <TableCell className="text-end tabular-nums">{model.dim}</TableCell>
                  <TableCell className="tabular-nums">
                    {model.segment_count === version.segment_count ? (
                      `${model.segment_count}개 (모든 구간)`
                    ) : (
                      <span className="font-medium text-destructive">
                        {model.segment_count}개 · 구간 {version.segment_count}개와 다릅니다
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section aria-labelledby="segments-title" className="space-y-4">
        <div className="space-y-2">
          <h2 id="segments-title" className="font-display text-xl">
            구간
          </h2>
          <p className="text-sm text-muted-foreground">
            듣기를 누르면 그 구간의 시작부터 재생하고 구간이 끝나면 멈춥니다. 독자에게도 이렇게
            재생됩니다.
          </p>
        </div>

        {audio ? (
          <TrackAudio
            ref={audioRef}
            src={audio.src}
            label={audio.label}
            onReload={audio.onReload}
            isReloading={audio.isReloading}
            onTimeUpdate={onTimeUpdate}
            onSeeked={onSeeked}
            onPause={() => setActiveId(null)}
          />
        ) : audioError ? (
          <ErrorState
            error={audioError}
            titles={{ failed: '음원 주소를 받지 못했습니다' }}
            onRetry={onRetryAudio}
          />
        ) : (
          <p role="status">음원 주소를 받는 중입니다.</p>
        )}

        {version.segments.length === 0 ? (
          <p className="bg-muted p-6 text-muted-foreground">
            이 버전에는 구간이 없어 검색에 나오지 않습니다.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>구간</TableHead>
                <TableHead>위치</TableHead>
                <TableHead>라벨</TableHead>
                <TableHead>벡터</TableHead>
                <TableHead>
                  <span className="sr-only">듣기</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {version.segments.map((segment) => (
                <SegmentRow
                  key={segment.id}
                  segment={segment}
                  isActive={segment.id === activeId}
                  canListen={audio !== null}
                  onListen={() => listen(segment)}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  )
}

function SegmentRow({
  segment,
  isActive,
  canListen,
  onListen,
}: {
  segment: AdminTrackSegment
  isActive: boolean
  canListen: boolean
  onListen: () => void
}) {
  return (
    <TableRow aria-current={isActive ? 'true' : undefined} className={isActive ? 'bg-accent' : ''}>
      <TableCell className="font-medium wrap-anywhere">
        {segment.id}
        {isActive && <p className="text-xs font-medium text-brand-ink">듣는 중</p>}
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {formatDuration(segment.start_ms)}–{formatDuration(segment.end_ms)}
        <p className="text-xs text-muted-foreground">
          {formatDuration(segment.end_ms - segment.start_ms)}
        </p>
      </TableCell>
      <TableCell className="min-w-40 text-sm">
        <Labels segment={segment} />
      </TableCell>
      <TableCell className="text-sm wrap-anywhere">
        {segment.embedding_models.length > 0 ? (
          segment.embedding_models.join(', ')
        ) : (
          <span className="font-medium text-destructive">없음</span>
        )}
      </TableCell>
      <TableCell className="text-end">
        {/* 다시 누르면 멈춘다. 켜고 끄는 버튼이라 이름은 그대로 두고 aria-pressed로 상태를 알린다.
            누른 뒤에도 포커스를 잃지 않도록 disabled 대신 aria-disabled를 쓴다. */}
        <Button
          variant="outline"
          aria-pressed={isActive}
          aria-disabled={!canListen}
          aria-label={`구간 ${segment.id} 듣기`}
          onClick={() => canListen && onListen()}
        >
          듣기
        </Button>
      </TableCell>
    </TableRow>
  )
}

function Labels({ segment }: { segment: AdminTrackSegment }) {
  const { valence, arousal, tags, gems } = segment
  if (valence === null && arousal === null && tags === null && gems === null) {
    return <span className="text-muted-foreground">없음</span>
  }
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3">
      {(valence !== null || arousal !== null) && (
        <>
          <dt className="text-muted-foreground">valence · arousal</dt>
          <dd>{`${valence ?? '없음'} · ${arousal ?? '없음'}`}</dd>
        </>
      )}
      {tags && (
        <>
          <dt className="text-muted-foreground">tags</dt>
          <dd className="wrap-anywhere">{tags.join(', ')}</dd>
        </>
      )}
      {gems && (
        <>
          <dt className="text-muted-foreground">gems</dt>
          <dd className="wrap-anywhere">{gems.join(', ')}</dd>
        </>
      )}
    </dl>
  )
}
