import { describe, expect, it } from 'vitest'

import type { BookDetail } from '@/entities/book'

import { resolveChapterNo } from './resolve-chapter'

const book = (lastChapter: number | null): BookDetail => ({
  id: 'b',
  title: '책',
  author: null,
  language: 'ko',
  version_no: 1,
  chapters: [
    { chapter_no: 1, title: '1장', first_sentence_idx: 0, last_sentence_idx: 9 },
    { chapter_no: 2, title: '2장', first_sentence_idx: 10, last_sentence_idx: 19 },
  ],
  last_position: lastChapter === null ? null : { chapter_no: lastChapter, first_sentence_idx: 0 },
})

describe('resolveChapterNo', () => {
  it('URL에 챕터가 없으면 마지막으로 읽은 챕터', () => {
    expect(resolveChapterNo(book(2), null)).toBe(2)
  })

  it('URL에 챕터가 없고 읽은 적이 없거나 없는 챕터를 읽었으면 첫 챕터', () => {
    expect(resolveChapterNo(book(null), null)).toBe(1)
    expect(resolveChapterNo(book(7), null)).toBe(1)
  })

  it('URL의 챕터가 있으면 그 챕터', () => {
    expect(resolveChapterNo(book(1), '2')).toBe(2)
  })

  it('URL의 챕터가 숫자가 아니거나 없는 챕터면 첫 챕터', () => {
    expect(resolveChapterNo(book(2), 'abc')).toBe(1)
    expect(resolveChapterNo(book(2), '9')).toBe(1)
  })

  it('챕터가 없는 책이면 null', () => {
    expect(resolveChapterNo({ ...book(null), chapters: [] }, null)).toBeNull()
  })
})
