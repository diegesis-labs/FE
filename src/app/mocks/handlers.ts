// 개발용 목 API. BE docs/API.md 4.2, 4.3, 4.5, 4.6, 4.9절 형식을 그대로 흉내 낸다.
// 켜는 법과 시나리오 전환: docs/architecture.md 3장 "목 API".
//
// 목 데이터(fixtures/books.json)는 저작권 보호 기간이 끝난 작품을 위키문헌에서 가져와
// 원작에는 장 구분이 없어서 장면이 바뀌는 자리(시간·장소가 넘어가는 곳)에서 3~4장으로 나누고,
// 마침표·물음표·느낌표 기준으로 문장을 나눴다 (곧은·굽은 따옴표 안은 나누지 않음).
// - 현진건 「운수 좋은 날」(1924), 김유정 「봄·봄」(1935), 이효석 「메밀꽃 필 무렵」(1936)
import { delay, http, HttpResponse } from 'msw'

import type { BookDetail, BookListResponse, BookSummary, Chapter } from '@/entities/book'
import type { Me } from '@/entities/user'
import type { BundleIssue, BundleUploadResponse } from '@/pages/admin'

import fixtures from './fixtures/books.json'
import { isMockAdmin, isMockLoggedIn, setMockLoggedIn } from './session'

type FixtureBook = {
  id: string
  title: string
  author: string
  language: string
  chapters: { title: string; paragraphs: string[][] }[]
}

/** 목 응답 시나리오. 브라우저 콘솔에서 localStorage.setItem('diegesis-mock', 'empty') 처럼 바꾼다 */
type Scenario =
  | 'normal'
  | 'empty'
  | 'unauthorized'
  | 'not-allowed'
  | 'error'
  | 'chapter-error'
  | 'broken'
  | 'bundle-new'
  | 'bundle-invalid'
  | 'bundle-too-large'
  | 'bundle-error'
  | 'bundle-offline'
const SCENARIO_KEY = 'diegesis-mock'
const SCENARIOS: readonly Scenario[] = [
  'empty',
  'unauthorized',
  'not-allowed',
  'error',
  'chapter-error',
  'broken',
  'bundle-new',
  'bundle-invalid',
  'bundle-too-large',
  'bundle-error',
  'bundle-offline',
]

function scenario(): Scenario {
  const value = localStorage.getItem(SCENARIO_KEY)
  return SCENARIOS.find((s) => s === value) ?? 'normal'
}

const API = import.meta.env.VITE_API_BASE_URL || '/api'
const LATENCY_MS = 400
const UPLOAD_LATENCY_MS = 1500

// 문장 번호(idx)는 책 전체에서 0부터 이어진다 (BE GLOSSARY "문장 번호").
const books = (fixtures as FixtureBook[]).map((book) => {
  let idx = 0
  const chapters: Chapter[] = book.chapters.map((chapter, i) => ({
    book_id: book.id,
    chapter_no: i + 1,
    title: chapter.title,
    paragraphs: chapter.paragraphs.map((sentences, paragraph_idx) => ({
      paragraph_idx,
      sentences: sentences.map((text) => ({ idx: idx++, text })),
    })),
  }))
  return { ...book, chapters }
})

const firstIdx = (c: Chapter) => c.paragraphs[0]?.sentences[0]?.idx ?? 0
const lastIdx = (c: Chapter) => c.paragraphs.at(-1)?.sentences.at(-1)?.idx ?? 0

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
    const error = scenarioError()
    if (error) return error
    if (!isMockAdmin()) return errorResponse(403, 'ADMIN_ONLY', '관리자만 쓸 수 있습니다.')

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

    const list: BookSummary[] =
      scenario() === 'empty'
        ? []
        : books.map(({ id, title, author, language, chapters }) => ({
            id,
            title,
            author,
            language,
            chapter_count: chapters.length,
          }))
    return HttpResponse.json<BookListResponse>({ books: list })
  }),

  http.get(`${API}/books/:bookId`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error

    const book = books.find((b) => b.id === params.bookId)
    if (!book) return notFound()

    // 이어 읽기를 볼 수 있도록 「봄·봄」만 2장을 읽던 중으로 둔다.
    const second = book.chapters[1]
    const detail: BookDetail = {
      id: book.id,
      title: book.title,
      author: book.author,
      language: book.language,
      chapters: book.chapters.map((c) => ({
        chapter_no: c.chapter_no,
        title: c.title,
        first_sentence_idx: firstIdx(c),
        last_sentence_idx: lastIdx(c),
      })),
      last_position:
        book.id === 'bombom' && second
          ? { chapter_no: second.chapter_no, first_sentence_idx: firstIdx(second) + 5 }
          : null,
    }
    return HttpResponse.json(detail)
  }),

  http.get(`${API}/books/:bookId/chapters/:chapterNo`, async ({ params }) => {
    await delay(LATENCY_MS)
    const error = scenarioError()
    if (error) return error
    if (scenario() === 'chapter-error') {
      return errorResponse(500, 'INTERNAL_ERROR', '서버에서 문제가 생겼습니다.')
    }

    const book = books.find((b) => b.id === params.bookId)
    const chapter = book?.chapters.find((c) => String(c.chapter_no) === params.chapterNo)
    if (!chapter) return errorResponse(404, 'NOT_FOUND', '요청한 챕터를 찾을 수 없습니다.')
    return HttpResponse.json(chapter)
  }),
]
