import { describe, expect, it } from 'vitest'

import { decideSwipe, decideTap } from './swipe'

describe('decideSwipe', () => {
  const WIDTH = 500 // 넘기는 거리 기준: 500 × 0.2 = 100

  it('움직이지 않으면 그대로', () => {
    expect(decideSwipe(0, 5, WIDTH)).toBe('stay')
  })

  it('보이는 너비의 20%를 넘게 끌면 넘긴다. 왼쪽은 다음, 오른쪽은 이전', () => {
    expect(decideSwipe(-101, 0, WIDTH)).toBe('next')
    expect(decideSwipe(101, 0, WIDTH)).toBe('prev')
    expect(decideSwipe(-100, 0, WIDTH)).toBe('stay')
  })

  it('짧아도 끈 방향으로 빠르게 튕기면 넘긴다', () => {
    expect(decideSwipe(-20, -0.6, WIDTH)).toBe('next')
    expect(decideSwipe(20, 0.6, WIDTH)).toBe('prev')
  })

  it('끈 방향과 반대로 튕기거나 느리면 그대로', () => {
    expect(decideSwipe(-20, 0.6, WIDTH)).toBe('stay')
    expect(decideSwipe(-20, -0.5, WIDTH)).toBe('stay')
  })
})

describe('decideTap', () => {
  it('왼쪽 1/3은 이전, 오른쪽 1/3은 다음, 가운데는 그대로', () => {
    expect(decideTap(10, 300)).toBe('prev')
    expect(decideTap(150, 300)).toBe('stay')
    expect(decideTap(290, 300)).toBe('next')
  })
})
