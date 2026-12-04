import { TRACK_PAGE_SIZE, type TrackListParams, type TrackSort } from '@/entities/track'

/** BE의 `q`는 100자까지다. 넘으면 400이므로 주소에서 읽을 때 자른다 */
export const QUERY_MAX_LENGTH = 100

const DEFAULTS: TrackListParams = { q: '', sort: 'id', page: 1 }

const parseSort = (value: string | null): TrackSort => (value === 'recent' ? 'recent' : 'id')

// 1 이상의 정수만 받는다. `01`, `1.5`, `-1`처럼 다르게 쓴 값은 기본값으로 읽는다.
const parsePage = (value: string | null) =>
  value !== null && /^[1-9]\d*$/.test(value) ? Number(value) : DEFAULTS.page

/** 주소의 쿼리(`?q=&sort=&page=`)를 곡 목록의 조건으로 읽는다. 형식이 맞지 않는 값은 기본값이다 */
export function parseTrackListParams(search: URLSearchParams): TrackListParams {
  return {
    q: (search.get('q') ?? '').trim().slice(0, QUERY_MAX_LENGTH),
    sort: parseSort(search.get('sort')),
    page: parsePage(search.get('page')),
  }
}

/** 곡 목록의 조건을 주소의 쿼리로 쓴다. 기본값은 쓰지 않는다. 쓸 것이 없으면 빈 문자열 */
export function toTrackListSearch({ q, sort, page }: TrackListParams): string {
  const search = new URLSearchParams()
  if (q !== DEFAULTS.q) search.set('q', q)
  if (sort !== DEFAULTS.sort) search.set('sort', sort)
  if (page !== DEFAULTS.page) search.set('page', String(page))
  const text = search.toString()
  return text === '' ? '' : `?${text}`
}

/** 조건 일부를 바꾼다. 찾는 말이나 순서가 바뀌면 페이지 번호의 뜻이 달라지므로 첫 페이지로 간다 */
export function updateTrackListParams(
  current: TrackListParams,
  change: Partial<TrackListParams>,
): TrackListParams {
  const resetsPage =
    change.page === undefined && (change.q !== undefined || change.sort !== undefined)
  return { ...current, ...change, ...(resetsPage ? { page: DEFAULTS.page } : {}) }
}

/** 곡 수로 페이지 수를 센다. 곡이 없어도 1페이지다 */
export const pageCount = (totalCount: number) =>
  Math.max(1, Math.ceil(totalCount / TRACK_PAGE_SIZE))
