import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import {
  type AdminTrackListResponse,
  adminTrackListQuery,
  type TrackListParams,
  type TrackSort,
} from '@/entities/track'
import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { formatDateTime, formatDuration } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'
import { PageTrail } from '@/shared/ui/page-trail'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import {
  pageCount,
  parseTrackListParams,
  QUERY_MAX_LENGTH,
  toTrackListSearch,
  updateTrackListParams,
} from '../model/track-list-params'

const SORT_LABELS: Record<TrackSort, string> = {
  id: '곡 ID 순',
  recent: '최근 적재 순',
}

const CONTROL =
  'h-11 border border-control-border bg-background px-4 disabled:bg-muted aria-invalid:border-destructive'

/** 적재된 곡의 목록 (BE docs/API.md 4.12절). 찾는 말, 순서, 페이지는 주소의 쿼리에 둔다 */
export function AdminTracksPage() {
  useDocumentTitle('적재된 음악 · 관리자')
  const id = useId()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const params = parseTrackListParams(searchParams)
  // 페이지를 넘기는 동안 앞 페이지를 두어 표가 깜빡이지 않게 한다.
  const tracks = useQuery({ ...adminTrackListQuery(params), placeholderData: keepPreviousData })

  // 입력창은 주소의 q를 따라간다. 뒤로 가기로 주소가 바뀌면 그린 중에 값을 맞춘다 (key로 다시 만들면 포커스를 잃는다).
  const [draft, setDraft] = useState(params.q)
  const [shownQ, setShownQ] = useState(params.q)
  if (shownQ !== params.q) {
    setShownQ(params.q)
    setDraft(params.q)
  }

  const go = (change: Partial<TrackListParams>) =>
    void navigate({ search: toTrackListSearch(updateTrackListParams(params, change)) })

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    go({ q: draft.trim() })
  }

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageTrail items={[{ label: '관리자', to: adminRoutes.home }, { label: '적재된 음악' }]} />
        <h1 className="font-display text-3xl leading-tight md:text-4xl">적재된 음악</h1>
        <p className="text-muted-foreground">
          곡을 고르면 버전마다 저장된 구간을 보고 들어 볼 수 있습니다.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <form role="search" onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="space-y-2">
            <label htmlFor={`${id}-q`} className="block text-xs">
              곡 ID, 제목, 아티스트로 찾기
            </label>
            <input
              id={`${id}-q`}
              name="q"
              type="search"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={QUERY_MAX_LENGTH}
              className={`${CONTROL} w-72 max-w-full`}
            />
          </div>
          <Button type="submit" variant="outline">
            찾기
          </Button>
        </form>
        <div className="space-y-2">
          <label htmlFor={`${id}-sort`} className="block text-xs">
            순서
          </label>
          <select
            id={`${id}-sort`}
            value={params.sort}
            onChange={(event) => go({ sort: event.target.value as TrackSort })}
            className={CONTROL}
          >
            {(Object.keys(SORT_LABELS) as TrackSort[]).map((sort) => (
              <option key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tracks.isPending ? (
        <p role="status">적재된 곡을 불러오는 중입니다.</p>
      ) : tracks.isError ? (
        <ErrorState
          error={tracks.error}
          titles={{ failed: '적재된 곡 목록을 불러오지 못했습니다' }}
          onRetry={() => void tracks.refetch()}
          action={
            <Button asChild variant="link">
              <Link to={adminRoutes.tracks()}>처음 목록으로</Link>
            </Button>
          }
        />
      ) : (
        <TrackListContent
          data={tracks.data}
          params={params}
          isUpdating={tracks.isPlaceholderData}
        />
      )}
    </div>
  )
}

function TrackListContent({
  data,
  params,
  isUpdating,
}: {
  data: AdminTrackListResponse
  params: TrackListParams
  isUpdating: boolean
}) {
  const pages = pageCount(data.total_count)
  const searchFor = (change: Partial<TrackListParams>) =>
    adminRoutes.tracks(toTrackListSearch(updateTrackListParams(params, change)))

  if (data.total_count === 0) {
    return params.q === '' ? (
      <p className="bg-muted p-6 text-muted-foreground">
        아직 적재된 곡이 없습니다. 관리자 첫 화면에서 음악 묶음을 올리면 여기에 보입니다.
      </p>
    ) : (
      <div className="space-y-3 bg-muted p-6">
        <p className="text-muted-foreground">‘{params.q}’에 맞는 곡이 없습니다.</p>
        <Button asChild variant="link" className="px-0">
          <Link to={searchFor({ q: '' })}>찾는 말 지우기</Link>
        </Button>
      </div>
    )
  }

  return (
    <section aria-label="곡 목록" aria-busy={isUpdating} className="space-y-4">
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {params.q === '' ? '모두' : `‘${params.q}’에 맞는 곡`}{' '}
        {data.total_count.toLocaleString('ko-KR')}곡 ·{' '}
        {params.page > pages ? `${pages}페이지까지 있습니다` : `${params.page} / ${pages}페이지`}
      </p>

      {data.tracks.length === 0 ? (
        <div className="space-y-3 bg-muted p-6">
          <p className="text-muted-foreground">이 페이지에는 곡이 없습니다.</p>
          <Button asChild variant="link" className="px-0">
            <Link to={searchFor({ page: 1 })}>첫 페이지로</Link>
          </Button>
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>곡</TableHead>
              <TableHead>아티스트</TableHead>
              <TableHead className="text-end">길이</TableHead>
              <TableHead className="text-end">최신 버전</TableHead>
              <TableHead className="text-end">버전 수</TableHead>
              <TableHead className="text-end">구간</TableHead>
              <TableHead>마지막 적재</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.tracks.map((track) => (
              <TableRow key={track.id}>
                <TableCell className="min-w-40">
                  <Link to={adminRoutes.track(track.id)} className="font-medium">
                    {track.title}
                  </Link>
                  <p className="text-xs wrap-anywhere text-muted-foreground">{track.id}</p>
                  {track.is_excluded && (
                    <p className="text-xs font-medium text-destructive">검색 제외</p>
                  )}
                </TableCell>
                <TableCell className="min-w-32">{track.artist}</TableCell>
                <TableCell className="text-end tabular-nums">
                  {formatDuration(track.duration_ms)}
                </TableCell>
                <TableCell className="text-end tabular-nums">{track.current_version_no}</TableCell>
                <TableCell className="text-end tabular-nums">{track.version_count}</TableCell>
                <TableCell className="text-end whitespace-nowrap tabular-nums">
                  {track.segment_count === 0 ? (
                    <span className="font-medium text-destructive">0 · 구간 없음</span>
                  ) : (
                    track.segment_count
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  <time dateTime={track.updated_at}>{formatDateTime(track.updated_at)}</time>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {pages > 1 && (
        // 넘길 수 없는 쪽도 같은 링크로 남겨 둔다. 사라지면 누른 링크의 포커스가 <body>로 떨어진다.
        <nav aria-label="페이지" className="flex flex-wrap items-center gap-3">
          <PageLink
            to={searchFor({ page: Math.min(params.page - 1, pages) })}
            enabled={params.page > 1}
          >
            이전 페이지
          </PageLink>
          <PageLink to={searchFor({ page: params.page + 1 })} enabled={params.page < pages}>
            다음 페이지
          </PageLink>
        </nav>
      )}
    </section>
  )
}

function PageLink({ to, enabled, children }: { to: string; enabled: boolean; children: string }) {
  return (
    <Button asChild variant="outline">
      <Link
        to={to}
        aria-disabled={!enabled}
        onClick={(event) => {
          if (!enabled) event.preventDefault()
        }}
      >
        {children}
      </Link>
    </Button>
  )
}
