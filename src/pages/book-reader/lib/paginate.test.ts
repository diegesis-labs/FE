import { describe, expect, it } from 'vitest'

import { buildPageLayout, nextViewRange, pageForAnchor, visibleRange } from './paginate'

// 쪽 너비 + 간격 = 100px. 쪽 n은 가로 n × 100부터 시작한다.
const STRIDE = 100

describe('buildPageLayout', () => {
  it('조각의 가로 위치로 쪽마다 첫 문장과 마지막 문장을 정한다', () => {
    const layout = buildPageLayout(
      'k',
      [
        { idx: 0, left: 0 },
        { idx: 1, left: 0 },
        { idx: 2, left: 100 },
        { idx: 3, left: 200 },
      ],
      STRIDE,
    )
    expect(layout.pageCount).toBe(3)
    expect(layout.ranges).toEqual([
      { first: 0, last: 1 },
      { first: 2, last: 2 },
      { first: 3, last: 3 },
    ])
  })

  it('여러 쪽에 걸친 문장은 걸친 쪽마다 범위에 들어가고, 시작 쪽은 첫 조각의 쪽이다', () => {
    const layout = buildPageLayout(
      'k',
      [
        { idx: 0, left: 0 },
        { idx: 1, left: 0 },
        { idx: 1, left: 100 },
        { idx: 2, left: 100 },
      ],
      STRIDE,
    )
    expect(layout.ranges).toEqual([
      { first: 0, last: 1 },
      { first: 1, last: 2 },
    ])
    expect(layout.startPage.get(1)).toBe(0)
    expect(layout.startPage.get(2)).toBe(1)
  })

  it('쪽 경계 1px 안쪽의 반올림 오차는 다음 쪽으로 본다', () => {
    const layout = buildPageLayout('k', [{ idx: 5, left: 99.2 }], STRIDE)
    expect(layout.startPage.get(5)).toBe(1)
  })

  it('문장이 없는 쪽은 앞 쪽의 마지막 문장으로 채운다', () => {
    const layout = buildPageLayout(
      'k',
      [
        { idx: 0, left: 0 },
        { idx: 4, left: 0 },
        { idx: 5, left: 200 },
      ],
      STRIDE,
    )
    expect(layout.ranges[1]).toEqual({ first: 4, last: 4 })
  })

  it('조각이 하나도 없으면 문장 0만 있는 한 쪽이다', () => {
    const layout = buildPageLayout('k', [], STRIDE)
    expect(layout.pageCount).toBe(1)
    expect(layout.ranges).toEqual([{ first: 0, last: 0 }])
  })
})

describe('pageForAnchor', () => {
  // 쪽 0: 0~3, 쪽 1: 3~6 (문장 3이 이어짐), 쪽 2: 7~9
  const layout = buildPageLayout(
    'k',
    [
      { idx: 0, left: 0 },
      { idx: 3, left: 0 },
      { idx: 3, left: 100 },
      { idx: 6, left: 100 },
      { idx: 7, left: 200 },
      { idx: 9, left: 200 },
    ],
    STRIDE,
  )

  it('atEnd면 마지막 쪽', () => {
    expect(pageForAnchor(layout, 0, true)).toBe(2)
  })

  it('기준 문장이 첫 문장인 쪽이 있으면 그 쪽', () => {
    expect(pageForAnchor(layout, 0, false)).toBe(0)
    expect(pageForAnchor(layout, 7, false)).toBe(2)
  })

  it('앞 쪽에서 이어지는 문장이 기준이면, 시작 쪽이 아니라 그 문장이 첫 문장인 쪽', () => {
    // 문장 3은 쪽 0에서 시작하지만 쪽 1의 첫 문장이다. 넘겨 보던 쪽보다 한 쪽 앞이 열리지 않게 한다.
    expect(pageForAnchor(layout, 3, false)).toBe(1)
  })

  it('쪽 중간에서 시작하는 문장이면 그 문장이 시작하는 쪽', () => {
    expect(pageForAnchor(layout, 6, false)).toBe(1)
  })

  it('표에 없는 번호면 그보다 앞에서 가장 가까운 문장의 쪽', () => {
    expect(pageForAnchor(layout, 8, false)).toBe(2)
  })

  it('앞에 문장이 없으면 첫 쪽', () => {
    const later = buildPageLayout('k', [{ idx: 10, left: 100 }], STRIDE)
    expect(pageForAnchor(later, 2, false)).toBe(0)
  })
})

describe('visibleRange', () => {
  const layout = buildPageLayout(
    'k',
    [
      { idx: 0, left: 0 },
      { idx: 2, left: 0 },
      { idx: 3, left: 100 },
      { idx: 5, left: 100 },
      { idx: 6, left: 200 },
    ],
    STRIDE,
  )

  it('한 쪽 보기는 그 쪽의 범위', () => {
    expect(visibleRange(layout, 1, 1)).toEqual({ first: 3, last: 5 })
  })

  it('두 쪽 보기는 첫 쪽의 첫 문장부터 둘째 쪽의 마지막 문장까지', () => {
    expect(visibleRange(layout, 0, 2)).toEqual({ first: 0, last: 5 })
  })

  it('마지막 쪽에서 두 쪽 보기면 있는 쪽까지만', () => {
    expect(visibleRange(layout, 2, 2)).toEqual({ first: 6, last: 6 })
  })
})

describe('nextViewRange', () => {
  // 쪽 0: 0~2, 쪽 1: 3~5, 쪽 2: 6
  const layout = buildPageLayout(
    'k',
    [
      { idx: 0, left: 0 },
      { idx: 2, left: 0 },
      { idx: 3, left: 100 },
      { idx: 5, left: 100 },
      { idx: 6, left: 200 },
    ],
    STRIDE,
  )

  it('한 쪽 보기는 다음 쪽의 범위', () => {
    expect(nextViewRange(layout, 0, 1)).toEqual({ first: 3, last: 5 })
  })

  it('두 쪽 보기는 다음 펼침의 범위. 마지막 펼침에 쪽이 하나뿐이면 그 쪽까지', () => {
    expect(nextViewRange(layout, 0, 2)).toEqual({ first: 6, last: 6 })
  })

  it('챕터의 마지막 화면이면 null (다음 화면은 다른 챕터)', () => {
    expect(nextViewRange(layout, 2, 1)).toBeNull()
    expect(nextViewRange(layout, 2, 2)).toBeNull()
  })
})
