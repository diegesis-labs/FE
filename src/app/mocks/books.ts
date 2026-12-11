// 목 API의 책 데이터. 견본 본문(fixtures/books.json)으로 독자용(BE docs/API.md 4.5, 4.6절)과
// 관리자용(4.11절) 응답을 만든다. 장면과 버전은 화면을 확인하기 위한 것이며 뜻이 없다.
import type {
  AdminBookDetail,
  AdminBookSummary,
  AdminBookVersionDetail,
  AdminChapter,
  BookDetail,
  BookSummary,
  Chapter,
  ChapterMeta,
  ReadingPosition,
  Scene,
} from '@/entities/book'

import fixtures from './fixtures/books.json'

type FixtureBook = {
  id: string
  title: string
  author: string
  language: string
  chapters: { title: string; paragraphs: string[][] }[]
}

/** 버전과 관계없는 챕터 본문. 견본은 버전마다 본문이 같고 장면만 다르다 */
type ChapterBody = Omit<Chapter, 'version_no'>

type MockVersion = { version_no: number; created_at: string }

// 「봄·봄」만 두 번 적재한 것으로 둔다. 업로드 목의 기본 응답(「봄·봄」 버전 2)과 맞춘다.
const VERSIONS: Record<string, MockVersion[]> = {
  'unsu-joeun-nal': [{ version_no: 1, created_at: '2026-11-30T02:10:12Z' }],
  bombom: [
    { version_no: 1, created_at: '2026-11-30T02:14:07Z' },
    { version_no: 2, created_at: '2026-12-01T05:12:33Z' },
  ],
  memilkkot: [{ version_no: 1, created_at: '2026-11-30T02:18:45Z' }],
}

const EMBEDDING_MODEL = { name: 'test-random', dim: 512 }

const CAPTIONS = [
  'A slow, wistful piano piece with a gentle sense of motion',
  'An old, warm radio ballad playing softly in the background',
  'tense, dark ambient strings, slow build, uneasy',
  'bright folk guitar with a light, walking rhythm',
]

// 문장 번호(idx)는 책 전체에서 0부터 이어진다 (BE GLOSSARY "문장 번호").
export const books = (fixtures as FixtureBook[]).map((book) => {
  let idx = 0
  const chapters: ChapterBody[] = book.chapters.map((chapter, i) => ({
    book_id: book.id,
    chapter_no: i + 1,
    title: chapter.title,
    paragraphs: chapter.paragraphs.map((sentences, paragraph_idx) => ({
      paragraph_idx,
      sentences: sentences.map((text) => ({ idx: idx++, text })),
    })),
  }))
  const versions = VERSIONS[book.id] ?? [{ version_no: 1, created_at: '2026-11-30T02:00:00Z' }]
  return { ...book, chapters, sentenceCount: idx, versions }
})

export type MockBook = (typeof books)[number]

export const findBook = (bookId: string | readonly string[] | undefined) =>
  books.find((b) => b.id === bookId)

const firstIdx = (c: ChapterBody) => c.paragraphs[0]?.sentences[0]?.idx ?? 0
const lastIdx = (c: ChapterBody) => c.paragraphs.at(-1)?.sentences.at(-1)?.idx ?? 0

const chapterMeta = (c: ChapterBody): ChapterMeta => ({
  chapter_no: c.chapter_no,
  title: c.title,
  first_sentence_idx: firstIdx(c),
  last_sentence_idx: lastIdx(c),
})

export const currentVersion = (book: MockBook) =>
  book.versions.at(-1) ?? { version_no: 1, created_at: '' }

// ---- 독자용 (4.5, 4.6절) ----

export const bookSummary = (book: MockBook): BookSummary => ({
  id: book.id,
  title: book.title,
  author: book.author,
  language: book.language,
  chapter_count: book.chapters.length,
})

/** 목의 읽은 위치 (BE docs/API.md 4.7절 `PUT .../last-position`). 새로고침 뒤에도 남게 localStorage에 둔다 */
export const LAST_POSITION_KEY = 'diegesis-mock-last-position'

function savedPositions(): Record<string, ReadingPosition> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LAST_POSITION_KEY) ?? '{}')
    return typeof value === 'object' && value !== null
      ? (value as Record<string, ReadingPosition>)
      : {}
  } catch {
    return {}
  }
}

export function saveLastPosition(bookId: string, position: ReadingPosition) {
  localStorage.setItem(
    LAST_POSITION_KEY,
    JSON.stringify({ ...savedPositions(), [bookId]: position }),
  )
}

/** 최신 버전의 챕터 범위. 없는 챕터면 undefined (4.6절과 같은 규칙) */
export function chapterRange(book: MockBook, chapterNo: number) {
  const body = book.chapters.find((c) => c.chapter_no === chapterNo)
  return body && { first: firstIdx(body), last: lastIdx(body) }
}

export function bookDetail(book: MockBook): BookDetail {
  // 저장한 위치가 없으면, 이어 읽기를 볼 수 있도록 「봄·봄」만 2장을 읽던 중으로 둔다.
  const second = book.chapters[1]
  const saved = savedPositions()[book.id]
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    language: book.language,
    version_no: currentVersion(book).version_no,
    chapters: book.chapters.map(chapterMeta),
    last_position:
      saved ??
      (book.id === 'bombom' && second
        ? { chapter_no: second.chapter_no, first_sentence_idx: firstIdx(second) + 5 }
        : null),
  }
}

export const chapter = (book: MockBook, body: ChapterBody): Chapter => ({
  ...body,
  version_no: currentVersion(book).version_no,
})

// ---- 관리자용 (4.11절) ----

/**
 * 버전의 장면. 책 전체의 문장을 챕터와 관계없이 일정한 길이로 묶고 사이에 장면 밖 문장 2개를 둔다.
 * 그래서 첫 문장은 장면 밖이고, 챕터 경계를 넘는 장면이 생긴다. 버전마다 길이를 달리해 차이가 보이게 한다.
 * 라벨은 다섯 장면마다 모두 담은 것 하나, `tags`만 담은 것 하나를 두고 나머지는 비운다 (BE D-59: 선택 필드).
 */
export function scenesOf(book: MockBook, versionNo: number): Scene[] {
  const length = versionNo === 1 ? 11 : 7
  const gap = 2
  const scenes: Scene[] = []
  for (let start = 1; start < book.sentenceCount; start += length + gap) {
    const i = scenes.length
    scenes.push({
      id: `${book.id}-s${String(i + 1).padStart(4, '0')}`,
      start_sentence_idx: start,
      end_sentence_idx: Math.min(start + length - 1, book.sentenceCount - 1),
      caption: CAPTIONS[i % CAPTIONS.length] ?? '',
      valence: i % 5 === 0 ? -0.35 : null,
      arousal: i % 5 === 0 ? 0.2 : null,
      tags: i % 5 === 0 ? ['calm', 'nostalgic'] : i % 5 === 1 ? ['tense'] : null,
      gems: i % 5 === 0 ? ['nostalgia'] : null,
      mentioned_tracks:
        i === 1
          ? [
              { title: 'Norwegian Wood (This Bird Has Flown)', artist: 'The Beatles' },
              { title: 'Michelle', artist: null },
            ]
          : [],
      embedding_models: [EMBEDDING_MODEL.name],
    })
  }
  return scenes
}

export const overlaps = (scene: Scene, first: number, last: number) =>
  scene.start_sentence_idx <= last && scene.end_sentence_idx >= first

export const findVersion = (book: MockBook, versionNo: string | readonly string[] | undefined) =>
  book.versions.find((v) => String(v.version_no) === versionNo)

export function adminBookSummary(book: MockBook): AdminBookSummary {
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    language: book.language,
    current_version_no: currentVersion(book).version_no,
    version_count: book.versions.length,
    created_at: book.versions[0]?.created_at ?? '',
    updated_at: currentVersion(book).created_at,
  }
}

export function adminBookDetail(book: MockBook): AdminBookDetail {
  const current = currentVersion(book).version_no
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    language: book.language,
    created_at: book.versions[0]?.created_at ?? '',
    updated_at: currentVersion(book).created_at,
    versions: [...book.versions]
      .reverse()
      .map((v) => ({ ...v, is_current: v.version_no === current })),
  }
}

export function adminVersionDetail(book: MockBook, version: MockVersion): AdminBookVersionDetail {
  const scenes = scenesOf(book, version.version_no)
  return {
    book_id: book.id,
    version_no: version.version_no,
    is_current: version.version_no === currentVersion(book).version_no,
    created_at: version.created_at,
    chapter_count: book.chapters.length,
    sentence_count: book.sentenceCount,
    scene_count: scenes.length,
    chapters: book.chapters.map((c) => {
      const meta = chapterMeta(c)
      return {
        ...meta,
        scene_count: scenes.filter((s) =>
          overlaps(s, meta.first_sentence_idx, meta.last_sentence_idx),
        ).length,
      }
    }),
    embedding_models: [{ ...EMBEDDING_MODEL, scene_count: scenes.length }],
  }
}

export function adminChapter(
  book: MockBook,
  version: MockVersion,
  body: ChapterBody,
): AdminChapter {
  const meta = chapterMeta(body)
  return {
    book_id: book.id,
    version_no: version.version_no,
    chapter_no: body.chapter_no,
    title: body.title,
    first_sentence_idx: meta.first_sentence_idx,
    last_sentence_idx: meta.last_sentence_idx,
    paragraphs: body.paragraphs,
    scenes: scenesOf(book, version.version_no).filter((s) =>
      overlaps(s, meta.first_sentence_idx, meta.last_sentence_idx),
    ),
  }
}
