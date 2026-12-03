import { useRef, type PointerEvent } from 'react'

import { DRAG_START_DISTANCE, EDGE_RESISTANCE, decideSwipe, decideTap } from '../lib/swipe'

type Gesture = {
  pointerId: number
  startX: number
  startY: number
  dragging: boolean
  /** 누를 때 글이 선택되어 있었는지. 그러면 탭은 선택을 푸는 데만 쓰고 쪽을 넘기지 않는다 */
  hadSelection: boolean
  /** 끌기를 시작할 때 띠가 도착 위치에서 떨어져 있던 거리 (미끄러지는 도중 잡은 경우) */
  baseDx: number
  /** 속도 계산용: 직전 두 이벤트의 위치와 시각 */
  prevX: number
  prevTime: number
  lastX: number
  lastTime: number
}

type SwipeOptions = {
  /** 끄는 동안 옮길 본문 띠 */
  trackRef: React.RefObject<HTMLDivElement | null>
  viewportWidth: number
  canPrev: boolean
  canNext: boolean
  onTurn: (dir: 1 | -1) => void
  /** 놓은 자리가 도착 위치라 미끄러짐(`transitionend`)이 없을 때 부른다. 끌기가 끊은 미끄러짐을 끝낸다 */
  onSlideEnd: () => void
}

/** 글이 선택되어 있는지 (커서만 있는 상태는 선택이 아님) */
const hasSelection = () => {
  const selection = window.getSelection()
  return selection !== null && !selection.isCollapsed && selection.toString() !== ''
}

/**
 * 띠가 지금 보이는 위치와 도착 위치의 차이. 미끄러지는 도중이면 0이 아니다.
 * 전환을 끄면 진행 중인 미끄러짐이 끝나 계산된 위치가 도착 위치가 된다.
 */
const takeOverSlide = (track: HTMLDivElement | null) => {
  if (!track) return 0
  const visible = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41
  const offset = parseFloat(track.style.getPropertyValue('--drag-dx') || '0')
  track.style.transition = 'none'
  const target = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41
  // 도착 위치에는 지난 끌기의 `--drag-dx`가 들어 있지 않다.
  return visible - (target - offset)
}

/** 놓을 때(`dragging` false) 띠가 미끄러져 가면 true. 이미 제자리면 `transitionend`가 오지 않는다 */
const setDrag = (track: HTMLDivElement | null, dx: number, dragging: boolean) => {
  if (!track) return false
  // React가 관리하지 않는 값만 바꾼다: CSS 변수, 인라인 transition, data 속성.
  // 기본 위치(transform)와 클래스는 React가 그린다.
  const offset = parseFloat(track.style.getPropertyValue('--drag-dx') || '0')
  track.style.setProperty('--drag-dx', `${dx}px`)
  if (dragging) {
    track.style.transition = 'none'
    delete track.dataset.settling
  } else {
    // 놓은 뒤에는 제자리 또는 새 쪽으로 미끄러져 간다 (transitionend에서 settling을 지운다).
    // 끌린 자리가 제자리면 미끄러짐이 없어 transitionend도 오지 않으므로 표시하지 않는다.
    track.style.removeProperty('transition')
    if (offset !== 0) track.dataset.settling = 'true'
  }
  return offset !== 0
}

/**
 * 무대에서 끌어 넘기기와 탭 넘기기. Pointer 이벤트라 터치·마우스·펜이 같은 코드로 동작한다.
 * 끄는 동안에는 띠의 `--drag-dx`만 바꿔서 매 움직임마다 다시 렌더하지 않는다.
 * 끄는 동안에만 무대에 `data-dragging`을 붙여 글 선택을 막는다. 그 밖에는 본문을 선택할 수 있다.
 */
export function useSwipe({
  trackRef,
  viewportWidth,
  canPrev,
  canNext,
  onTurn,
  onSlideEnd,
}: SwipeOptions) {
  const gesture = useRef<Gesture | null>(null)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    // 두 번째 손가락(확대 등)은 무시한다. 첫 손가락의 끌기를 덮어쓰면 띠가 끌린 자리에 남는다.
    if (!event.isPrimary) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false,
      hadSelection: hasSelection(),
      baseDx: 0,
      prevX: event.clientX,
      prevTime: event.timeStamp,
      lastX: event.clientX,
      lastTime: event.timeStamp,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return
    const dx = event.clientX - g.startX
    const dy = event.clientY - g.startY

    if (!g.dragging) {
      if (Math.abs(dx) < DRAG_START_DISTANCE || Math.abs(dx) < Math.abs(dy)) return
      g.dragging = true
      g.baseDx = takeOverSlide(trackRef.current)
      event.currentTarget.setPointerCapture(event.pointerId)
      event.currentTarget.dataset.dragging = 'true'
      // 끌기 전 8px 사이에 마우스가 시작한 선택을 지운다. 쪽을 넘기면 선택한 글도 화면 밖으로 나간다.
      window.getSelection()?.removeAllRanges()
    }

    // 더 넘길 쪽이 없는 방향이면 덜 따라오게 해서 끝이라는 것을 보여 준다.
    const blocked = (dx > 0 && !canPrev) || (dx < 0 && !canNext)
    setDrag(trackRef.current, g.baseDx + (blocked ? dx * EDGE_RESISTANCE : dx), true)
    g.prevX = g.lastX
    g.prevTime = g.lastTime
    g.lastX = event.clientX
    g.lastTime = event.timeStamp
  }

  const finish = (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const g = gesture.current
    if (!g || g.pointerId !== event.pointerId) return
    gesture.current = null

    if (!g.dragging) {
      if (cancelled) return
      // 선택을 푸는 탭이거나 방금 끌어서 글을 선택했으면 쪽을 넘기지 않는다.
      if (g.hadSelection || hasSelection()) return
      const rect = event.currentTarget.getBoundingClientRect()
      const tap = decideTap(event.clientX - rect.left, rect.width)
      if (tap === 'next' && canNext) onTurn(1)
      if (tap === 'prev' && canPrev) onTurn(-1)
      return
    }

    // 끌기를 풀면 띠가 기본 위치(넘겼다면 새 쪽)로 미끄러져 간다.
    delete event.currentTarget.dataset.dragging
    // 미끄러지는 도중 잡았다가 정확히 도착 위치에서 놓으면 끊긴 미끄러짐의 끝을 알릴 이벤트가 없다.
    // 그대로 두면 장 경계를 넘던 중일 때 장이 바뀌지 않고 멈춘다.
    if (!setDrag(trackRef.current, 0, false)) onSlideEnd()
    if (cancelled) return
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
