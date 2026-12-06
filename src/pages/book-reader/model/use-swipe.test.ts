import { renderHook } from '@testing-library/react'
import type { PointerEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useSwipe } from './use-swipe'

const WIDTH = 500 // 넘기는 거리 기준: 500 × 0.2 = 100

function setup({ canPrev = true, canNext = true } = {}) {
  const onTurn = vi.fn<(dir: 1 | -1) => void>()
  const stage = document.createElement('div')
  stage.setPointerCapture = vi.fn()
  stage.getBoundingClientRect = () => new DOMRect(0, 0, WIDTH, 400)
  const { result } = renderHook(() => useSwipe({ viewportWidth: WIDTH, canPrev, canNext, onTurn }))

  let time = 0
  /** `dt`는 앞 이벤트에서 흐른 시간(ms). 기본은 천천히 움직이는 100ms */
  const event = (clientX: number, dt = 100) => {
    time += dt
    return {
      isPrimary: true,
      pointerType: 'touch',
      button: 0,
      pointerId: 1,
      clientX,
      clientY: 100,
      timeStamp: time,
      currentTarget: stage,
    } as unknown as PointerEvent<HTMLElement>
  }
  const handlers = () => result.current

  /** xs[0]에서 누르고 나머지 자리로 움직인 뒤 마지막 자리에서 놓는다 */
  const drag = (...xs: number[]) => {
    handlers().onPointerDown(event(xs[0]!))
    for (const x of xs.slice(1)) handlers().onPointerMove(event(x))
    handlers().onPointerUp(event(xs.at(-1)!))
  }
  const tap = (x: number) => {
    handlers().onPointerDown(event(x))
    handlers().onPointerUp(event(x))
  }
  const fling = (from: number, to: number) => {
    handlers().onPointerDown(event(from))
    handlers().onPointerMove(event(from + Math.sign(to - from) * 15))
    // 마지막 움직임을 10ms 만에 하고 바로 놓는다: 빠르게 튕기기
    handlers().onPointerMove(event(to, 10))
    handlers().onPointerUp(event(to, 0))
  }

  return { onTurn, stage, drag, tap, fling, event, handlers }
}

describe('useSwipe', () => {
  it('보이는 너비의 20%를 넘게 왼쪽으로 끌어 놓으면 다음, 오른쪽이면 이전으로 넘긴다', () => {
    const { onTurn, drag } = setup()

    drag(300, 250, 150)
    drag(150, 200, 300)

    expect(onTurn.mock.calls).toEqual([[1], [-1]])
  })

  it('조금만 끌고 천천히 놓으면 넘기지 않는다', () => {
    const { onTurn, drag } = setup()

    drag(300, 280, 250)

    expect(onTurn).not.toHaveBeenCalled()
  })

  it('짧아도 빠르게 튕기면 넘긴다', () => {
    const { onTurn, fling } = setup()

    fling(300, 260)

    expect(onTurn).toHaveBeenCalledWith(1)
  })

  it('넘길 쪽이 없는 방향이면 끌어도 넘기지 않는다', () => {
    const { onTurn, drag } = setup({ canPrev: false, canNext: false })

    drag(300, 250, 150)
    drag(150, 200, 300)

    expect(onTurn).not.toHaveBeenCalled()
  })

  it('오른쪽 1/3을 누르면 다음, 왼쪽 1/3은 이전, 가운데는 넘기지 않는다', () => {
    const { onTurn, tap } = setup()

    tap(450)
    tap(50)
    tap(250)

    expect(onTurn.mock.calls).toEqual([[1], [-1]])
  })

  it('끄는 도중 취소되면(브라우저가 손동작을 가져감) 넘기지 않는다', () => {
    const { onTurn, event, handlers } = setup()

    handlers().onPointerDown(event(300))
    handlers().onPointerMove(event(150))
    handlers().onPointerCancel(event(150))

    expect(onTurn).not.toHaveBeenCalled()
  })

  it('끄는 동안 무대에 아무 표시도 남기지 않는다 (글자는 움직이지 않고 놓을 때 바로 바뀐다)', () => {
    const { stage, event, handlers } = setup()

    handlers().onPointerDown(event(300))
    handlers().onPointerMove(event(150))

    expect(stage.getAttribute('style')).toBeNull()
    expect(Object.keys(stage.dataset)).toEqual([])
  })
})
