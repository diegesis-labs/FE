import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import {
  adminTrackDetailQuery,
  adminTrackKeys,
  adminTrackListQuery,
  adminTrackVersionQuery,
  TRACK_PAGE_SIZE,
} from './admin-track-queries'

function stubFetch(body: unknown = {}) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } }),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** fetch가 받은 주소의 경로와 쿼리 */
function calledUrl(fetchMock: ReturnType<typeof stubFetch>) {
  const url = new URL(String(fetchMock.mock.calls[0]?.[0]))
  return { pathname: url.pathname, query: Object.fromEntries(url.searchParams) }
}

const fetchQuery = <T>(options: Parameters<QueryClient['fetchQuery']>[0]) =>
  new QueryClient().fetchQuery(options) as Promise<T>

describe('adminTrackListQuery', () => {
  it('한 페이지는 50곡이다', () => {
    expect(TRACK_PAGE_SIZE).toBe(50)
  })

  it('기본값이면 limit과 offset만 보낸다', async () => {
    const fetchMock = stubFetch({ total_count: 0, tracks: [] })
    await fetchQuery(adminTrackListQuery({ q: '', sort: 'id', page: 1 }))
    expect(calledUrl(fetchMock)).toEqual({
      pathname: '/api/admin/tracks',
      query: { limit: '50', offset: '0' },
    })
  })

  it('페이지는 offset으로, recent와 공백을 뗀 q를 함께 보낸다', async () => {
    const fetchMock = stubFetch({ total_count: 0, tracks: [] })
    await fetchQuery(adminTrackListQuery({ q: '  Quiet ', sort: 'recent', page: 3 }))
    expect(calledUrl(fetchMock).query).toEqual({
      limit: '50',
      offset: '100',
      sort: 'recent',
      q: 'Quiet',
    })
  })

  it('공백뿐인 q는 보내지 않는다', async () => {
    const fetchMock = stubFetch({ total_count: 0, tracks: [] })
    await fetchQuery(adminTrackListQuery({ q: '   ', sort: 'id', page: 1 }))
    expect(calledUrl(fetchMock).query).not.toHaveProperty('q')
  })

  it('쿼리 키는 관리자 곡 목록 아래에 찾는 말, 순서, 페이지를 담는다', () => {
    expect(adminTrackListQuery({ q: 'a', sort: 'recent', page: 2 }).queryKey).toEqual([
      'admin',
      'tracks',
      'list',
      { q: 'a', sort: 'recent', page: 2 },
    ])
  })
})

describe('adminTrackDetailQuery', () => {
  it('곡 ID를 인코딩해서 부른다', async () => {
    const fetchMock = stubFetch()
    await fetchQuery(adminTrackDetailQuery('track/1 a'))
    expect(calledUrl(fetchMock).pathname).toBe('/api/admin/tracks/track%2F1%20a')
  })

  it('쿼리 키는 목록과 섞이지 않는다', () => {
    expect(adminTrackDetailQuery('list').queryKey).toEqual(['admin', 'tracks', 'detail', 'list'])
  })
})

describe('adminTrackVersionQuery', () => {
  it('곡 ID와 버전 번호로 부른다', async () => {
    const fetchMock = stubFetch()
    await fetchQuery(adminTrackVersionQuery('track_0001100', 2))
    expect(calledUrl(fetchMock).pathname).toBe('/api/admin/tracks/track_0001100/versions/2')
  })

  it('쿼리 키는 곡의 키 아래에 버전을 둔다', () => {
    expect(adminTrackVersionQuery('t', 2).queryKey).toEqual([
      ...adminTrackKeys.detail('t'),
      'versions',
      2,
    ])
  })
})
