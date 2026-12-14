// 개발용 목 API. BE docs/API.md 4.2, 4.3, 4.5, 4.6, 4.7, 4.9, 4.11절 형식을 그대로 흉내 낸다.
// 켜는 법과 시나리오 전환: docs/architecture.md 3장 "목 API".
//
// 목 데이터(fixtures/books.json)는 저작권 보호 기간이 끝난 작품을 위키문헌에서 가져와
// 원작에는 장 구분이 없어서 장면이 바뀌는 자리(시간·장소가 넘어가는 곳)에서 3~4장으로 나누고,
// 마침표·물음표·느낌표 기준으로 문장을 나눴다 (곧은·굽은 따옴표 안은 나누지 않음).
// - 현진건 「운수 좋은 날」(1924), 김유정 「봄·봄」(1935), 이효석 「메밀꽃 필 무렵」(1936)
import { delay, http, HttpResponse } from 'msw'

import type {
  AdminBookListResponse,
  BookListResponse,
  BookSummary,
  AdminBookSummary,
} from '@/entities/book'
import type { TrackSort } from '@/entities/track'
import type { Me } from '@/entities/user'
import type { BundleIssue, BundleUploadResponse } from '@/pages/admin'

import {
  adminBookDetail,
  adminBookSummary,
  adminChapter,
  adminVersionDetail,
  bookDetail,
  books,
  bookSummary,
  chapter,
  findBook,
  findVersion,
  saveLastPosition,
} from './books'
import { notifyPosition, parseLastPosition, recordEvent } from './position'
import { isMockAdmin, isMockLoggedIn, setMockLoggedIn } from './session'
import {
  isMockSpotifyConnected,
  isSpotifyScenario,
  setMockSpotifyConnected,
  startMockPlayback,
} from './spotify'
import {
  findTrack,
  listTracks,
  MOCK_AUDIO_PATH,
  trackDetail,
  trackVersionDetail,
  trackWav,
} from './tracks'

/** 목 응답 시나리오. 브라우저 콘솔에서 localStorage.setItem('diegesis-mock', 'empty') 처럼 바꾼다 */
type Scenario =
  | 'normal'
  | 'empty'
  | 'unauthorized'
  | 'not-allowed'
  | 'error'
  | 'chapter-error'
  | 'position-error'
  | 'position-empty'
  | 'broken'
  | 'bundle-new'
  | 'bundle-music'
  | 'bundle-invalid'
  | 'bundle-too-large'
  | 'bundle-error'
  | 'bundle-offline'
  | 'spotify-free'
  | 'spotify-autoplay'
  | 'spotify-unavailable'
const SCENARIO_KEY = 'diegesis-mock'
const SCENARIOS: readonly Scenario[] = [
  'empty',
  'unauthorized',
  'not-allowed',
  'error',
  'chapter-error',
  'position-error',
  'position-empty',
  'broken',
  'bundle-new',
  'bundle-music',
  'bundle-invalid',
  'bundle-too-large',
  'bundle-error',
  'bundle-offline',
  'spotify-free',
  'spotify-autoplay',
  'spotify-unavailable',
]

function scenario(): Scenario {
  const value = localStorage.getItem(SCENARIO_KEY)
  return SCENARIOS.find((s) => s === value) ?? 'normal'
}

const API = import.meta.env.VITE_API_BASE_URL || '/api'
const LATENCY_MS = 400
/** 위치 알림은 쪽을 넘길 때마다 나가므로 조금 짧게 둔다. 미리 받기가 기다림을 숨기는지 볼 수 있을 만큼은 둔다 */
const POSITION_LATENCY_MS = 300
const UPLOAD_LATENCY_MS = 1500

function errorResponse(status: number, code: string, message: string) {
  return HttpResponse.json({ code, message }, { status })
}

const notAuthenticated = () => errorResponse(401, 'NOT_AUTHENTICATED', '로그인이 필요합니다.')

/** 보호된 경로의 관문(BE docs/API.md 2.2절)과 시나리오. 에러면 에러 응답, 아니면 undefined */
function scenarioError() {
  switch (scenario()) {
    case 'unauthorized':
      return notAuthenticated()
    case 'not-allowed':
      return errorResponse(403, 'NOT_ALLOWED', '허용 목록에 없는 계정입니다.')
    case 'error':
      return errorResponse(500, 'INTERNAL_ERROR', '서버에서 문제가 생겼습니다.')
    default:
      return isMockLoggedIn() ? undefined : notAuthenticated()
  }
}

const MOCK_ME: Me = {
  id: '6f1c2b8e-4a3d-4c1e-9b7a-2d5e8f0a1b3c',
  email: 'reader@example.com',
  display_name: '독자',
  role: 'user',
}

// 빈 file, line_no가 없는 오류, 화면에 다 보이지 않는 긴 목록을 함께 넣는다.
const MOCK_BUNDLE_ISSUES: BundleIssue[] = [
  { file: '', reason: '묶음 전체에 관한 오류의 예시입니다.' },
  { file: 'manifest.json', reason: '등록되지 않은 임베딩 모델(MuQ-MuLan)입니다.' },
  {
    file: 'scenes.jsonl',
    line_no: 7,
    reason: 'end_sentence_idx(455)가 마지막 문장 인덱스(440)보다 큽니다.',
  },
  { file: 'scenes.jsonl', line_no: 9, reason: 'gems에 쓸 수 없는 값(fear)이 있습니다.' },
  ...Array.from({ length: 60 }, (_, i) => ({
    file: 'sentences.jsonl',
    line_no: i + 1,
    reason: `idx가 ${i}이어야 하는데 ${i + 1}입니다.`,
  })),
]

/** 업로드 시나리오의 응답. 목은 zip을 검증하거나 책 목록을 바꾸지 않는다. */
function bundleResponse() {
  switch (scenario()) {
    case 'bundle-invalid':
      return HttpResponse.json(
        {
          code: 'BUNDLE_INVALID',
          message: '묶음이 규격에 맞지 않습니다.',
          detail: MOCK_BUNDLE_ISSUES,
        },
        { status: 422 },
      )
    case 'bundle-too-large':
      // BE에 닿기 전에 nginx나 Cloud Run이 거절한 413. BE 형식이 아니라서 code가 없다.
      return HttpResponse.html('<h1>413 Request Entity Too Large</h1>', { status: 413 })
    case 'bundle-error':
      return errorResponse(500, 'INTERNAL_ERROR', '서버에서 문제가 생겼습니다.')
    case 'bundle-offline':
      return HttpResponse.error()
    case 'bundle-music':
      // 곡이 20개를 넘어 성공 화면에 다 보이지 않는 묶음. 첫 곡은 기존 곡의 새 버전이다.
      return HttpResponse.json<BundleUploadResponse>({
        bundle_type: 'music',
        music: {
          track_count: 23,
          new_track_count: 22,
          segment_count: 118,
          tracks: Array.from({ length: 23 }, (_, i) => ({
            id: `track_${String(1100 + i).padStart(7, '0')}`,
            version_no: i === 0 ? 2 : 1,
          })),
        },
        ignored_fields: [{ file: 'tracks.jsonl', field: 'album' }],
        normalized_embeddings: [],
      })
    case 'bundle-new':
      return HttpResponse.json<BundleUploadResponse>({
        bundle_type: 'book',
        book: { id: 'bombom', version_no: 1 },
        ignored_fields: [],
        normalized_embeddings: [],
      })
    default:
      return HttpResponse.json<BundleUploadResponse>({
        bundle_type: 'book',
        book: { id: 'bombom', version_no: 2 },
        ignored_fields: [{ file: 'scenes.jsonl', field: 'literary_tags' }],
        normalized_embeddings: [{ file: 'scene_embeddings.muq-mulan.parquet', count: 12 }],
      })
  }
}

const notFound = () => errorResponse(404, 'NOT_FOUND', '요청한 책을 찾을 수 없습니다.')
const chapterNotFound = () => errorResponse(404, 'NOT_FOUND', '요청한 챕터를 찾을 수 없습니다.')
const validationError = () =>
  errorResponse(400, 'VALIDATION_ERROR', '요청 형식이 올바르지 않습니다.')

/** 경로의 번호가 정수인지. 정수가 아니면 BE는 404가 아니라 400을 응답한다 (BE docs/API.md 4.6절) */
const isInteger = (value: string | readonly string[] | undefined) =>
  typeof value === 'string' && /^-?\d+$/.test(value)

/** 관리자 경로의 관문. 사용자 관문을 먼저 거친다 (BE docs/API.md 2.2절) */
function adminError() {
  const error = scenarioError()
  if (error) return error
  return isMockAdmin() ? undefined : errorResponse(403, 'ADMIN_ONLY', '관리자만 쓸 수 있습니다.')
}

/** `empty` 시나리오에서는 적재된 책이 없다 */
const adminFindBook = (bookId: string | readonly string[] | undefined) =>
  scenario() === 'empty' ? undefined : findBook(bookId)

export const handlers = [
  http.get(`${API}/me`, async () => {
    await delay(LATENCY_MS)
    return (
      scenarioError() ??
      HttpResponse.json<Me>({ ...MOCK_ME, role: isMockAdmin() ? 'admin' : 'user' })
    )
  }),

  // 로그아웃은 관문을 거치지 않고 언제나 204다 (BE docs/API.md 4.2절).
  http.post(`${API}/auth/logout`, async () => {
    await delay(LATENCY_MS)
    setMockLoggedIn(false)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(`${API}/admin/bundles`, async ({ request }) => {
    await delay(UPLOAD_LATENCY_MS)
    const error = adminError()
    if (error) return error

    const form = await request.formData()
    if (!(form.get('file') instanceof File)) {
      return errorResponse(400, 'VALIDATION_ERROR', '요청 형식이 올바르지 않습니다.')
    }
    return bundleResponse()
  }),

  http.get(`${API}/books`, async () => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    // 형식이 깨진 200 응답. 목록 화면이 그려지지 못해 라우트 에러 화면이 나온다.
    if (scenario() === 'broken') return HttpResponse.json({})

    const list: BookSummary[] = scenario() === 'empty' ? [] : books.map(bookSummary)
    return HttpResponse.json<BookListResponse>({ books: list })
  }),

  http.get(`${API}/books/:bookId`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error

    const book = findBook(params.bookId)
    if (!book) return notFound()
    return HttpResponse.json(bookDetail(book))
  }),

  http.get(`${API}/books/:bookId/chapters/:chapterNo`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    if (scenario() === 'chapter-error') {
      return errorResponse(500, 'INTERNAL_ERROR', '서버에서 문제가 생겼습니다.')
    }
    if (!isInteger(params.chapterNo)) return validationError()

    const book = findBook(params.bookId)
    const body = book?.chapters.find((c) => String(c.chapter_no) === params.chapterNo)
    if (!book || !body) return chapterNotFound()
    return HttpResponse.json(chapter(book, body))
  }),

  // 위치 알림과 읽은 위치 (BE docs/API.md 4.7절). 검증 규칙(400, 404)도 BE와 같다.
  http.post(`${API}/books/:bookId/position`, async ({ params, request }) => {
    await delay(POSITION_LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    if (scenario() === 'position-error') {
      return errorResponse(500, 'INTERNAL_ERROR', '서버에서 문제가 생겼습니다.')
    }
    const book = findBook(params.bookId)
    if (!book) return notFound()

    const body: unknown = await request.json().catch(() => undefined)
    const result = notifyPosition(book, body, scenario() === 'position-empty')
    if (result.status === 400) return validationError()
    if (result.status === 404) return chapterNotFound()
    return HttpResponse.json(result.body)
  }),

  // 반응 기록 (BE docs/API.md 4.8절)
  http.post(`${API}/recommendations/:id/events`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    const body: unknown = await request.json().catch(() => undefined)
    const result = recordEvent(String(params.id), body)
    if (result.status === 400) return validationError()
    if (result.status === 404) {
      return errorResponse(404, 'NOT_FOUND', '요청한 선곡 기록을 찾을 수 없습니다.')
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.put(`${API}/books/:bookId/last-position`, async ({ params, request }) => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    const book = findBook(params.bookId)
    if (!book) return notFound()

    const body: unknown = await request.json().catch(() => undefined)
    const result = parseLastPosition(book, body)
    if (result.status === 400) return validationError()
    if (result.status === 404) return chapterNotFound()
    saveLastPosition(book.id, result.body)
    return new HttpResponse(null, { status: 204 })
  }),

  // 관리자의 적재된 책 조회 (BE docs/API.md 4.11절). 관문, 400, 404 규칙은 4.5, 4.6절과 같다.
  http.get(`${API}/admin/books`, async () => {
    await delay(LATENCY_MS)
    const error = adminError()
    if (error) return error

    const list: AdminBookSummary[] = scenario() === 'empty' ? [] : books.map(adminBookSummary)
    return HttpResponse.json<AdminBookListResponse>({ books: list })
  }),

  http.get(`${API}/admin/books/:bookId`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = adminError()
    if (error) return error

    const book = adminFindBook(params.bookId)
    if (!book) return notFound()
    return HttpResponse.json(adminBookDetail(book))
  }),

  http.get(`${API}/admin/books/:bookId/versions/:versionNo`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = adminError()
    if (error) return error
    if (!isInteger(params.versionNo)) return validationError()

    const book = adminFindBook(params.bookId)
    const version = book && findVersion(book, params.versionNo)
    if (!book || !version) return errorResponse(404, 'NOT_FOUND', '요청한 버전을 찾을 수 없습니다.')
    return HttpResponse.json(adminVersionDetail(book, version))
  }),

  http.get(
    `${API}/admin/books/:bookId/versions/:versionNo/chapters/:chapterNo`,
    async ({ params }) => {
      await delay(LATENCY_MS)
      const error = adminError()
      if (error) return error
      if (scenario() === 'chapter-error') {
        return errorResponse(500, 'INTERNAL_ERROR', '서버에서 문제가 생겼습니다.')
      }
      if (!isInteger(params.versionNo) || !isInteger(params.chapterNo)) return validationError()

      const book = adminFindBook(params.bookId)
      const version = book && findVersion(book, params.versionNo)
      const body = book?.chapters.find((c) => String(c.chapter_no) === params.chapterNo)
      if (!book || !version || !body) return chapterNotFound()
      return HttpResponse.json(adminChapter(book, version, body))
    },
  ),

  // 관리자의 적재된 음악 조회 (BE docs/API.md 4.12절). `empty` 시나리오에서는 적재된 곡이 없다.
  http.get(`${API}/admin/tracks`, async ({ request }) => {
    await delay(LATENCY_MS)
    const error = adminError()
    if (error) return error

    const search = new URL(request.url).searchParams
    const limit = search.get('limit') ?? '50'
    const offset = search.get('offset') ?? '0'
    const sort = search.get('sort') ?? 'id'
    const q = search.get('q') ?? ''
    if (
      !/^\d+$/.test(limit) ||
      !/^\d+$/.test(offset) ||
      Number(limit) < 1 ||
      Number(limit) > 200 ||
      (sort !== 'id' && sort !== 'recent') ||
      q.length > 100
    ) {
      return validationError()
    }
    return HttpResponse.json(
      listTracks(scenario() !== 'empty', {
        q,
        sort: sort as TrackSort,
        limit: Number(limit),
        offset: Number(offset),
      }),
    )
  }),

  http.get(`${API}/admin/tracks/:trackId`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = adminError()
    if (error) return error

    const track = scenario() === 'empty' ? undefined : findTrack(params.trackId)
    if (!track) return errorResponse(404, 'NOT_FOUND', '요청한 곡을 찾을 수 없습니다.')
    return HttpResponse.json(trackDetail(track))
  }),

  http.get(`${API}/admin/tracks/:trackId/versions/:versionNo`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = adminError()
    if (error) return error
    if (!isInteger(params.versionNo)) return validationError()

    const track = scenario() === 'empty' ? undefined : findTrack(params.trackId)
    const version = track && trackVersionDetail(track, params.versionNo)
    if (!version) return errorResponse(404, 'NOT_FOUND', '요청한 버전을 찾을 수 없습니다.')
    return HttpResponse.json(version)
  }),

  // Spotify 연결 (BE docs/API.md 4.13절, Phase 34). 연결 상태는 localStorage(`diegesis-mock-spotify`)에 둔다.
  // 실제로는 Spotify 동의 화면과 BE 콜백을 거친다. 목은 연결을 바로 켜고 결과 주소를 동의 화면 주소로 준다.
  http.post(`${API}/spotify/connect`, async () => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    setMockSpotifyConnected(true)
    return HttpResponse.json({ authorization_url: '/?spotify=connected' })
  }),

  http.post(`${API}/spotify/token`, async () => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    if (!isMockSpotifyConnected()) {
      return errorResponse(404, 'SPOTIFY_NOT_CONNECTED', 'Spotify를 연결하지 않았습니다.')
    }
    return HttpResponse.json({
      access_token: 'mock-spotify-access-token',
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    })
  }),

  http.delete(`${API}/spotify/connection`, async () => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    setMockSpotifyConnected(false)
    return new HttpResponse(null, { status: 204 })
  }),

  // Spotify Web API의 재생 요청. 가짜 SDK 기기에서 곡을 재생한다 (`spotify.ts`).
  http.put('https://api.spotify.com/v1/me/player/play', async ({ request }) => {
    if (isSpotifyScenario('spotify-unavailable')) return new HttpResponse(null, { status: 403 })
    const body = (await request.json().catch(() => undefined)) as { uris?: unknown } | undefined
    const uri = Array.isArray(body?.uris) ? body.uris[0] : undefined
    if (typeof uri !== 'string') return new HttpResponse(null, { status: 400 })
    if (!startMockPlayback(uri)) return new HttpResponse(null, { status: 404 })
    return new HttpResponse(null, { status: 204 })
  }),

  // 서명된 음원 주소 대신 쓰는 목의 음원. 저장소에 음원 파일을 두지 않으려고 요청마다 만든다.
  // 브라우저는 `Range`로 나눠 받을 수 있는 음원만 원하는 위치로 옮긴다. R2처럼 206으로 응답한다.
  http.get(`${MOCK_AUDIO_PATH}/:file`, ({ params, request }) => {
    const wav = trackWav(params.file)
    if (!wav) return new HttpResponse(null, { status: 404 })
    const size = wav.byteLength
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '')
    if (!range) {
      return HttpResponse.arrayBuffer(wav, {
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Length': String(size),
          'Accept-Ranges': 'bytes',
        },
      })
    }
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    if (start >= size || start > end) {
      return new HttpResponse(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${size}` },
      })
    }
    return HttpResponse.arrayBuffer(wav.slice(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': 'audio/wav',
        'Content-Length': String(end - start + 1),
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Accept-Ranges': 'bytes',
      },
    })
  }),
]
