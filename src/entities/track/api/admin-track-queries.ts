import { queryOptions } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'

import type {
  AdminTrackDetail,
  AdminTrackListResponse,
  AdminTrackVersionDetail,
  TrackSort,
} from '../model/admin-types'

/** 곡 목록의 한 페이지 크기. BE의 `limit`은 1~200 */
export const TRACK_PAGE_SIZE = 50

/** 곡 목록의 찾는 말, 순서, 페이지(1부터) */
export type TrackListParams = {
  q: string
  sort: TrackSort
  page: number
}

const trackPath = (trackId: string) => `/admin/tracks/${encodeURIComponent(trackId)}`

/** 관리자 곡 조회의 쿼리 키. 곡 ID가 `list`여도 목록과 섞이지 않게 `list`, `detail`로 나눈다 */
export const adminTrackKeys = {
  all: ['admin', 'tracks'] as const,
  list: (params: TrackListParams) => ['admin', 'tracks', 'list', params] as const,
  detail: (trackId: string) => ['admin', 'tracks', 'detail', trackId] as const,
  version: (trackId: string, versionNo: number) =>
    ['admin', 'tracks', 'detail', trackId, 'versions', versionNo] as const,
}

export const adminTrackListQuery = (params: TrackListParams) =>
  queryOptions({
    queryKey: adminTrackKeys.list(params),
    queryFn: () => {
      const q = params.q.trim()
      return apiClient.get<AdminTrackListResponse>('/admin/tracks', {
        query: {
          limit: TRACK_PAGE_SIZE,
          offset: (params.page - 1) * TRACK_PAGE_SIZE,
          sort: params.sort === 'id' ? undefined : params.sort,
          q: q === '' ? undefined : q,
        },
      })
    },
  })

/** 곡 하나. 응답의 `audio_url`은 요청마다 새로 발급되므로, 재생이 실패하면 이 쿼리를 다시 받는다 */
export const adminTrackDetailQuery = (trackId: string) =>
  queryOptions({
    queryKey: adminTrackKeys.detail(trackId),
    queryFn: () => apiClient.get<AdminTrackDetail>(trackPath(trackId)),
  })

export const adminTrackVersionQuery = (trackId: string, versionNo: number) =>
  queryOptions({
    queryKey: adminTrackKeys.version(trackId, versionNo),
    queryFn: () =>
      apiClient.get<AdminTrackVersionDetail>(`${trackPath(trackId)}/versions/${versionNo}`),
  })
