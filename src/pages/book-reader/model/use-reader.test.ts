import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { MemoryRouter, useNavigationType, useSearchParams } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { type BookDetail, type Chapter, chapterQuery } from '@/entities/book'

import type { PageLayout } from '../lib/paginate'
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

// jsdom에는 크기와 다단 배치가 없어서, 무대 크기와 쪽 재기는 대역으로 준다. 한 화면에 한 쪽이다.
vi.mock('@/shared/lib/dom', () => ({
  useElementSize: () => ({ ref: () => {}, width: 600, height: 500 }),
  useMediaQuery: () => false,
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
