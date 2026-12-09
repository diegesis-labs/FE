import { afterEach, describe, expect, it } from 'vitest'

import { applySeasonalFavicon, isChristmasSeason } from './season-icon'

// 브라우저 시간으로 판정하므로, 날짜는 실행 환경의 시간대와 상관없게 로컬 시각으로 만든다.
describe('isChristmasSeason', () => {
  it('12월 1일 0시부터 12월 25일 끝까지는 크리스마스 기간이다', () => {
    expect(isChristmasSeason(new Date(2026, 11, 1, 0, 0))).toBe(true)
    expect(isChristmasSeason(new Date(2026, 11, 9, 12, 0))).toBe(true)
    expect(isChristmasSeason(new Date(2026, 11, 25, 23, 59, 59))).toBe(true)
  })

  it('11월 30일 끝, 12월 26일 0시, 다른 달은 기간이 아니다', () => {
    expect(isChristmasSeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false)
    expect(isChristmasSeason(new Date(2026, 11, 26, 0, 0))).toBe(false)
    expect(isChristmasSeason(new Date(2026, 11, 31, 12, 0))).toBe(false)
    expect(isChristmasSeason(new Date(2027, 0, 1, 0, 0))).toBe(false)
    expect(isChristmasSeason(new Date(2027, 6, 15, 12, 0))).toBe(false)
  })
})

describe('applySeasonalFavicon', () => {
  afterEach(() => {
    document.head.innerHTML = ''
  })

  function addIcon(href: string) {
    const link = document.createElement('link')
    link.rel = 'icon'
    link.setAttribute('href', href)
    document.head.appendChild(link)
    return link
  }

  it('크리스마스 기간이면 탭 아이콘을 크리스마스 버전으로 바꾼다', () => {
    const link = addIcon('/favicon.ico')
    applySeasonalFavicon(document, new Date(2026, 11, 9))
    expect(link.getAttribute('href')).toBe('/favicon-christmas.ico')
  })

  it('기간이 아니면 탭 아이콘을 그대로 둔다', () => {
    const link = addIcon('/favicon.ico')
    applySeasonalFavicon(document, new Date(2026, 11, 26))
    expect(link.getAttribute('href')).toBe('/favicon.ico')
  })

  it('apple-touch-icon은 바꾸지 않는다', () => {
    addIcon('/favicon.ico')
    const touch = document.createElement('link')
    touch.rel = 'apple-touch-icon'
    touch.setAttribute('href', '/apple-touch-icon.png')
    document.head.appendChild(touch)
    applySeasonalFavicon(document, new Date(2026, 11, 9))
    expect(touch.getAttribute('href')).toBe('/apple-touch-icon.png')
  })

  it('탭 아이콘 링크가 없어도 에러 없이 끝난다', () => {
    expect(() => applySeasonalFavicon(document, new Date(2026, 11, 9))).not.toThrow()
  })
})
