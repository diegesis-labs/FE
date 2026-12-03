import { describe, expect, it } from 'vitest'

import type { BookDetail } from '@/entities/book'

import { positionParams, resolvePosition } from './resolve-position'

const book = (last: BookDetail['last_position']): BookDetail => ({
  id: 'b',
  title: '책',
  author: null,
  language: 'ko',
  version_no: 1,
  chapters: [
    { chapter_no: 1, title: '1장', first_sentence_idx: 0, last_sentence_idx: 9 },
    { chapter_no: 2, title: '2장', first_sentence_idx: 10, last_sentence_idx: 19 },
    { chapter_no: 3, title: '3장', first_sentence_idx: 20, last_sentence_idx: 20 },
  ],
  last_position: last,
})

const at = (b: BookDetail, query: string) => resolvePosition(b, new URLSearchParams(query))

describe('resolvePosition', () => {
  it('URL의 s가 챕터 범위 안이면 그 문장', () => {
    expect(at(book(null), 'chapter=2&s=15')).toMatchObject({ chapterNo: 2, anchor: 15 })
  })

  it('URL의 s가 챕터 밖이거나 정수가 아니면 챕터 첫 문장', () => {
    expect(at(book(null), 'chapter=2&s=3')?.anchor).toBe(10)
    expect(at(book(null), 'chapter=2&s=12.5')?.anchor).toBe(10)
    expect(at(book(null), 'chapter=2&s=')?.anchor).toBe(10)
  })

  it('URL에 챕터가 없으면 마지막 읽은 위치의 문장', () => {
    expect(at(book({ chapter_no: 2, first_sentence_idx: 13 }), '')).toMatchObject({
      chapterNo: 2,
      anchor: 13,
    })
  })

  it('URL에 챕터가 있으면 마지막 읽은 위치를 쓰지 않는다', () => {
    expect(at(book({ chapter_no: 2, first_sentence_idx: 13 }), 'chapter=2')?.anchor).toBe(10)
  })

  it('마지막 읽은 문장이 챕터 범위 밖이면 챕터 첫 문장', () => {
    expect(at(book({ chapter_no: 2, first_sentence_idx: 50 }), '')?.anchor).toBe(10)
  })

  it('기준 문장이 챕터의 마지막 문장이면 atEnd (문장이 하나뿐인 챕터는 아님)', () => {
    expect(at(book(null), 'chapter=2&s=19')?.atEnd).toBe(true)
    expect(at(book(null), 'chapter=2&s=18')?.atEnd).toBe(false)
    expect(at(book(null), 'chapter=3&s=20')?.atEnd).toBe(false)
  })

  it('챕터가 없는 책이면 null', () => {
    expect(at({ ...book(null), chapters: [] }, '')).toBeNull()
  })
})

describe('positionParams', () => {
  it('URL 검색 값으로 바꾼다', () => {
    expect(positionParams(2, 15)).toEqual({ chapter: '2', s: '15' })
  })
})
