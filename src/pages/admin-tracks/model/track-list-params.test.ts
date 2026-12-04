import { describe, expect, it } from 'vitest'

import {
  pageCount,
  parseTrackListParams,
  toTrackListSearch,
  updateTrackListParams,
} from './track-list-params'

const parse = (search: string) => parseTrackListParams(new URLSearchParams(search))

describe('parseTrackListParams', () => {
  it('쿼리가 없으면 기본값이다', () => {
    expect(parse('')).toEqual({ q: '', sort: 'id', page: 1 })
  })

  it('q, sort, page를 읽는다', () => {
    expect(parse('?q=Quiet&sort=recent&page=3')).toEqual({ q: 'Quiet', sort: 'recent', page: 3 })
  })

  it.each(['0', '-1', '1.5', 'abc', '', '01'])('page=%j는 1로 읽는다', (page) => {
    expect(parse(`?page=${page}`).page).toBe(1)
  })

  it('모르는 sort는 id로 읽는다', () => {
    expect(parse('?sort=title').sort).toBe('id')
  })

  it('q는 앞뒤 공백을 떼고 100자까지만 읽는다 (BE는 100자를 넘으면 400)', () => {
    expect(parse('?q=%20a%20').q).toBe('a')
    expect(parse(`?q=${'가'.repeat(120)}`).q).toBe('가'.repeat(100))
  })
})

describe('toTrackListSearch', () => {
  it('기본값은 주소에 쓰지 않는다', () => {
    expect(toTrackListSearch({ q: '', sort: 'id', page: 1 })).toBe('')
  })

  it('기본값이 아닌 것만 쓴다', () => {
    expect(toTrackListSearch({ q: 'a b', sort: 'recent', page: 2 })).toBe(
      '?q=a+b&sort=recent&page=2',
    )
  })

  it('읽은 값을 다시 쓰면 같은 값으로 읽힌다', () => {
    const params = { q: '봄', sort: 'recent', page: 4 } as const
    expect(parse(toTrackListSearch(params))).toEqual(params)
  })
})

describe('updateTrackListParams', () => {
  const current = { q: 'a', sort: 'id', page: 3 } as const

  it('찾는 말이 바뀌면 첫 페이지로 간다', () => {
    expect(updateTrackListParams(current, { q: 'b' })).toEqual({ q: 'b', sort: 'id', page: 1 })
  })

  it('순서가 바뀌면 첫 페이지로 간다', () => {
    expect(updateTrackListParams(current, { sort: 'recent' })).toEqual({
      q: 'a',
      sort: 'recent',
      page: 1,
    })
  })

  it('페이지만 바꾸면 찾는 말과 순서는 그대로다', () => {
    expect(updateTrackListParams(current, { page: 4 })).toEqual({ q: 'a', sort: 'id', page: 4 })
  })
})

describe('pageCount', () => {
  it.each([
    [0, 1],
    [1, 1],
    [50, 1],
    [51, 2],
    [1250, 25],
  ])('곡 %i개 → %i페이지', (total, pages) => {
    expect(pageCount(total)).toBe(pages)
  })
})
