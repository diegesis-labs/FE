import { describe, expect, it } from 'vitest'

import { DOCK_CLEARANCE, MAX_PAGE_WIDTH, pageGeometry } from './geometry'

describe('pageGeometry', () => {
  it('넓은 화면의 한 쪽 보기는 최대 너비를 넘지 않는다', () => {
    const g = pageGeometry(1200, 800, 1, 16)
    expect(g.pageWidth).toBe(MAX_PAGE_WIDTH)
    expect(g.pagesPerView).toBe(1)
    expect(g.viewportWidth).toBe(MAX_PAGE_WIDTH)
    expect(g.pageStride).toBe(MAX_PAGE_WIDTH + g.gap)
  })

  it('두 쪽 보기는 가운데 여백을 빼고 반씩 나눈다', () => {
    // 데스크톱 좌우 여백 40, 가운데 여백 80: (1000 - 80 - 80) / 2 = 420
    const g = pageGeometry(1000, 800, 2, 16)
    expect(g.pageWidth).toBe(420)
    expect(g.gap).toBe(80)
    expect(g.pagesPerView).toBe(2)
    expect(g.viewportWidth).toBe(420 * 2 + 80)
  })

  it('화면이 넓어도 한 쪽을 받으면 한 쪽이다 (너비로 모드를 고르지 않는다)', () => {
    const g = pageGeometry(1600, 900, 1, 16)
    expect(g.pagesPerView).toBe(1)
    expect(g.viewportWidth).toBe(MAX_PAGE_WIDTH)
  })

  it('768px보다 좁으면 좌우 여백이 16px이다', () => {
    const g = pageGeometry(375, 600, 1, 16)
    expect(g.pageWidth).toBe(375 - 32)
    expect(g.gap).toBe(32)
  })

  it('쪽 높이는 줄 높이(본문 글자 크기 × 1.8)의 배수로 내린다', () => {
    // 데스크톱 위 여백 40, 아래 여백 56(음악 알약 자리): 800 - 96 = 704, 줄 높이 28.8 → 24줄 = 691.2 → 691
    expect(pageGeometry(1200, 800, 1, 16).pageHeight).toBe(691)
    // 글자 20px → 줄 높이 36 → 19줄 = 684
    expect(pageGeometry(1200, 800, 1, 20).pageHeight).toBe(684)
    // 701 - 96 = 605 → 21줄 × 28.8 = 604.8 → 604
    expect(pageGeometry(1200, 701, 1, 16).pageHeight).toBe(604)
  })

  it('본문 글자 크기(px)를 받아 줄 높이를 정하고 그대로 돌려준다', () => {
    // 125%: 16 × 1.25 = 20px → 줄 높이 36. 700 - 96 = 604 → 16줄 = 576
    const g = pageGeometry(1200, 700, 1, 20)
    expect(g.fontSize).toBe(20)
    expect(g.pageHeight).toBe(576)
    // 같은 무대에서 100%: 줄 높이 28.8 → 20줄 = 576
    expect(pageGeometry(1200, 700, 1, 16).pageHeight).toBe(576)
  })

  it('쪽 아래에 음악 알약 자리(DOCK_CLEARANCE)를 비운다 (Phase 39)', () => {
    expect(DOCK_CLEARANCE).toBe(56)
    // 데스크톱: 위 40, 아래 56
    const desktop = pageGeometry(1200, 800, 1, 16)
    expect(desktop.padTop).toBe(40)
    expect(desktop.padBottom).toBe(DOCK_CLEARANCE)
    // 좁은 화면: 위 24, 아래 56. 600 - 80 = 520 → 18줄 = 518.4 → 518
    const narrow = pageGeometry(375, 600, 1, 16)
    expect(narrow.padTop).toBe(24)
    expect(narrow.padBottom).toBe(DOCK_CLEARANCE)
    expect(narrow.pageHeight).toBe(518)
  })

  it('무대 크기를 모르면(0) 크기가 음수가 되지 않는다', () => {
    const g = pageGeometry(0, 0, 1, 16)
    expect(g.pageWidth).toBe(0)
    expect(g.pageHeight).toBe(0)
  })
})
