import { useRef, type PointerEvent } from 'react'

import { DRAG_START_DISTANCE, decideSwipe, decideTap } from '../lib/swipe'

type Gesture = {
  pointerId: number
  startX: number
  startY: number
  dragging: boolean
  /** 속도 계산용: 직전 두 이벤트의 위치와 시각 */
  prevX: number
  prevTime: number
  lastX: number
  lastTime: number
}

type SwipeOptions = {
  viewportWidth: number
  canPrev: boolean
  canNext: boolean
  onTurn: (dir: 1 | -1) => void
}

/**
 * 무대에서 끌어 넘기기와 탭 넘기기. Pointer 이벤트라 터치·마우스·펜이 같은 코드로 동작한다.
 * 끄는 동안 글자는 움직이지 않는다. 놓을 때 끈 거리와 속도로 넘길지 정하고, 넘기면 화면이 바로 바뀐다 (Phase 29).
 */
export function useSwipe({ viewportWidth, canPrev, canNext, onTurn }: SwipeOptions) {
  const gesture = useRef<Gesture | null>(null)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // 두 번째 손가락(확대 등)은 무시한다. 첫 손가락의 끌기를 덮어쓰지 않는다.
    if (!event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
      prevX: event.clientX,
      prevTime: event.timeStamp,
      lastX: event.clientX,
      lastTime: event.timeStamp,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return

    if (!g.dragging) {
      const dx = event.clientX - g.startX
      const dy = event.clientY - g.startY
      if (Math.abs(dx) < DRAG_START_DISTANCE || Math.abs(dx) < Math.abs(dy)) return
      g.dragging = true
      // 무대 밖에서 놓아도 놓은 것을 받는다.
      event.currentTarget.setPointerCapture(event.pointerId)
    }

    g.prevX = g.lastX
    g.prevTime = g.lastTime
    g.lastX = event.clientX
    g.lastTime = event.timeStamp
  }

  const finish = (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return
    gesture.current = null
    if (cancelled) return

    if (!g.dragging) {
      const rect = event.currentTarget.getBoundingClientRect()
      const tap = decideTap(event.clientX - rect.left, rect.width)
      if (tap === 'next' && canNext) onTurn(1)
      if (tap === 'prev' && canPrev) onTurn(-1)
      return
    }

    const dx = event.clientX - g.startX
    const elapsed = event.timeStamp - g.prevTime
    const velocity = elapsed > 0 ? (event.clientX - g.prevX) / elapsed : 0
    const decision = decideSwipe(dx, velocity, viewportWidth)
    if (decision === 'next' && canNext) onTurn(1)
    if (decision === 'prev' && canPrev) onTurn(-1)
  }

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: (event: PointerEvent<HTMLElement>) => finish(event, false),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => finish(event, true),
  }
}
