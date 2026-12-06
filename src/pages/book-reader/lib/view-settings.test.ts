import { describe, expect, it } from 'vitest'

import {
  canShowSpread,
  defaultViewSettings,
  FONT_SCALES,
  parseViewSettings,
  stepFontScale,
} from './view-settings'

describe('stepFontScale', () => {
  it('다섯 단계를 한 단계씩 오르내린다', () => {
    expect(FONT_SCALES).toEqual([0.875, 1, 1.125, 1.25, 1.5])
    expect(stepFontScale(1, 1)).toBe(1.125)
    expect(stepFontScale(1.25, 1)).toBe(1.5)
    expect(stepFontScale(1, -1)).toBe(0.875)
  })

  it('끝 단계에서는 더 가지 않는다', () => {
    expect(stepFontScale(1.5, 1)).toBe(1.5)
    expect(stepFontScale(0.875, -1)).toBe(0.875)
  })
})

describe('parseViewSettings', () => {
  it('저장한 값을 읽는다', () => {
    expect(parseViewSettings('{"pagesPerView":2,"fontScale":1.25}')).toEqual({
      pagesPerView: 2,
      fontScale: 1.25,
    })
  })

  it('없거나 망가졌거나 범위 밖 값이면 저장값이 없는 것으로 본다', () => {
    expect(parseViewSettings(null)).toBeNull()
    expect(parseViewSettings('{')).toBeNull()
    expect(parseViewSettings('null')).toBeNull()
    expect(parseViewSettings('"two"')).toBeNull()
    expect(parseViewSettings('{"pagesPerView":3,"fontScale":1}')).toBeNull()
    expect(parseViewSettings('{"pagesPerView":1,"fontScale":2}')).toBeNull()
    expect(parseViewSettings('{"pagesPerView":1}')).toBeNull()
  })
})

describe('defaultViewSettings', () => {
  it('첫 방문이 데스크톱 크기면 두 쪽, 아니면 한 쪽이고 글자 크기는 100%', () => {
    expect(defaultViewSettings(true)).toEqual({ pagesPerView: 2, fontScale: 1 })
    expect(defaultViewSettings(false)).toEqual({ pagesPerView: 1, fontScale: 1 })
  })
})

describe('canShowSpread', () => {
  it('쪽 하나가 320px 이상 나와야 두 쪽을 그린다 (데스크톱 여백: 무대 폭 800px부터)', () => {
    expect(canShowSpread(799)).toBe(false)
    expect(canShowSpread(800)).toBe(true)
    expect(canShowSpread(0)).toBe(false)
  })
})
