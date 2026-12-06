import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { type BookDetail, type Chapter, chapterQuery } from '@/entities/book'

import type { PageLayout } from '../lib/paginate'
import { VIEW_SETTINGS_STORAGE_KEY } from '../lib/view-settings'
import { useReader } from './use-reader'

// 챕터 셋, 챕터마다 문장 10개. 한 쪽에 5문장씩 2쪽이다 (쪽 표는 아래 대역이 준다).
const SENTENCES = 10
const CHAPTERS = [1, 2, 3]
const first = (chapterNo: number) => (chapterNo - 1) * SENTENCES

const BOOK: BookDetail = {
  id: 'b1',
  title: '책',
  author: null,
  language: 'ko',
  version_no: 1,
  chapters: CHAPTERS.map((n) => ({
    chapter_no: n,
    title: `${n}장`,
    first_sentence_idx: first(n),
    last_sentence_idx: first(n) + SENTENCES - 1,
  })),
  last_position: null,
}

const chapterOf = (n: number): Chapter => ({
  book_id: BOOK.id,
  version_no: 1,
  chapter_no: n,
  title: `${n}장`,
  paragraphs: [
    {
      paragraph_idx: 0,
      sentences: Array.from({ length: SENTENCES }, (_, i) => ({
        idx: first(n) + i,
        text: `문장 ${first(n) + i}.`,
      })),
    },
  ],
})

/** 두 쪽짜리 쪽 표: 0쪽은 앞 5문장, 1쪽은 뒤 5문장 */
const layoutOf = (n: number): PageLayout => {
  const base = first(n)
  return {
    key: `chapter-${n}`,
    pageCount: 2,
    ranges: [
      { first: base, last: base + 4 },
      { first: base + 5, last: base + 9 },
    ],
    startPage: new Map(Array.from({ length: SENTENCES }, (_, i) => [base + i, i < 5 ? 0 : 1])),
  }
}

// jsdom에는 크기와 다단 배치가 없어서, 무대 크기·미디어 쿼리와 쪽 재기는 대역으로 준다.
// 기본은 무대 폭 600px, 데스크톱 크기 아님 → 첫 방문 한 쪽.
const screen = vi.hoisted(() => ({ width: 600, wide: false }))
vi.mock('@/shared/lib/dom', () => ({
  useElementSize: () => ({ ref: () => {}, width: screen.width, height: 500 }),
  useMediaQuery: () => screen.wide,
  useFontsVersion: () => 0,
  usePreloadGlyphs: () => {},
  useRootFontSize: () => 16,
}))
vi.mock('./use-pagination', () => ({
  usePagination: (chapter: Chapter | undefined) => ({
    measureRef: () => {},
    layout: chapter ? layoutOf(chapter.chapter_no) : null,
  }),
}))

beforeEach(() => {
  localStorage.clear()
  screen.width = 600
  screen.wide = false
})

const saveSettings = (pagesPerView: number, fontScale: number) =>
  localStorage.setItem(VIEW_SETTINGS_STORAGE_KEY, JSON.stringify({ pagesPerView, fontScale }))

function setup(url: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  for (const n of CHAPTERS) {
    queryClient.setQueryData(chapterQuery(BOOK.id, BOOK.version_no, n).queryKey, chapterOf(n))
  }
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(MemoryRouter, { initialEntries: [url] }, children),
    )
  const { result } = renderHook(
    () => {
      const reader = useReader(BOOK)
      const [params] = useSearchParams()
      return { reader, params, navigation: useNavigationType() }
    },
    { wrapper },
  )
  const turn = (dir: 1 | -1) => act(() => result.current.reader.turn(dir))
  const at = () => ({
    chapter: result.current.params.get('chapter'),
    s: result.current.params.get('s'),
    view: result.current.reader.view,
  })
  return { result, turn, at }
}

describe('useReader 쪽 넘김', () => {
  it('챕터 안에서는 다음 화면의 첫 문장으로 가고 방문 기록을 쌓지 않는다', () => {
    const { result, turn, at } = setup('/?chapter=1&s=0')

    turn(1)

    expect(at()).toEqual({ chapter: '1', s: '5', view: 1 })
    expect(result.current.navigation).toBe('REPLACE')
  })

  it('챕터의 마지막 화면에서 다음으로 넘기면 바로 다음 챕터 첫 화면이 된다', () => {
    const { result, turn, at } = setup('/?chapter=1&s=5')

    turn(1)

    expect(at()).toEqual({ chapter: '2', s: '10', view: 0 })
    // 뒤로 가기로 앞 챕터에 돌아갈 수 있다.
    expect(result.current.navigation).toBe('PUSH')
  })

  it('챕터의 첫 화면에서 이전으로 넘기면 바로 이전 챕터 마지막 화면이 된다', () => {
    const { turn, at } = setup('/?chapter=2&s=10')

    turn(-1)

    expect(at()).toEqual({ chapter: '1', s: '9', view: 1 })
  })

  it('챕터 경계를 넘은 뒤에도 이어서 넘길 수 있다', () => {
    const { turn, at } = setup('/?chapter=1&s=5')

    turn(1)
    turn(1)
    turn(1)

    expect(at()).toEqual({ chapter: '3', s: '20', view: 0 })
  })

  it('책의 처음과 끝에서는 더 넘기지 않는다', () => {
    const start = setup('/?chapter=1&s=0')
    expect(start.result.current.reader.canPrev).toBe(false)
    start.turn(-1)
    expect(start.at()).toEqual({ chapter: '1', s: '0', view: 0 })

    const end = setup('/?chapter=3&s=25')
    expect(end.result.current.reader.canNext).toBe(false)
    expect(end.result.current.reader.atBookEnd).toBe(true)
    end.turn(1)
    expect(end.at()).toEqual({ chapter: '3', s: '25', view: 1 })
  })
})

describe('useReader 보기 설정', () => {
  it('넓은 가로 화면이어도 설정이 한 쪽이면 한 쪽이다', () => {
    screen.width = 1200
    screen.wide = true
    saveSettings(1, 1)
    const { result } = setup('/?chapter=1&s=0')

    expect(result.current.reader.geometry.pagesPerView).toBe(1)
  })

  it('설정이 두 쪽이면 두 쪽이고, 두 쪽을 담을 수 없는 무대에서는 한 쪽으로 그린다', () => {
    screen.width = 1200
    saveSettings(2, 1)
    const wide = setup('/?chapter=1&s=0')
    expect(wide.result.current.reader.geometry.pagesPerView).toBe(2)
    expect(wide.result.current.reader.canSpread).toBe(true)

    screen.width = 700
    const narrow = setup('/?chapter=1&s=0')
    expect(narrow.result.current.reader.geometry.pagesPerView).toBe(1)
    expect(narrow.result.current.reader.canSpread).toBe(false)
    // 저장된 설정은 두 쪽 그대로다. 다시 넓어지면 두 쪽으로 돌아온다.
    expect(narrow.result.current.reader.viewSettings.settings.pagesPerView).toBe(2)
  })

  it('글자 크기 설정이 본문 글자 크기(브라우저 기본 × 단계)가 된다', () => {
    saveSettings(1, 1.25)
    const { result } = setup('/?chapter=1&s=0')

    expect(result.current.reader.geometry.fontSize).toBe(20)
  })

  it('쪽 보기를 바꾸면 확정 수가 오른다', () => {
    screen.width = 1200
    const { result } = setup('/?chapter=1&s=0')
    expect(result.current.reader.viewSettings.settingsCommit).toBe(0)

    act(() => result.current.reader.viewSettings.setPagesPerView(2))

    expect(result.current.reader.geometry.pagesPerView).toBe(2)
    expect(result.current.reader.viewSettings.settingsCommit).toBe(1)
  })
})
