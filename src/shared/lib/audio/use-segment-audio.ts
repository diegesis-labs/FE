import { useEffect, useEffectEvent, useRef } from 'react'

/** 재생할 구간과 재생 여부. 주소가 없으면 대상 자체를 null로 준다. */
export type SegmentTarget = {
  src: string
  startMs: number
  endMs: number
  playing: boolean
}

type SegmentAudioHandlers = {
  /** 구간 끝(`endMs`)에 닿았거나 파일이 먼저 끝났다. 멈춘 뒤에 한 번 부른다 */
  onEnded: () => void
  /** 음원을 불러오지 못했다 (주소 만료, 네트워크) */
  onError: () => void
  /** 브라우저가 사용자 조작 없는 재생을 막았다 */
  onBlocked: () => void
}

function start(audio: HTMLAudioElement, onBlocked: () => void) {
  audio.play().catch((error: unknown) => {
    // AbortError는 새 주소나 pause가 앞 재생을 끊은 것이라 알릴 일이 아니다.
    // 불러오기 실패(NotSupportedError)는 error 이벤트로 따로 알린다.
    if (error instanceof DOMException && error.name === 'NotAllowedError') onBlocked()
  })
}

/**
 * 오디오 요소 하나로 곡의 구간을 재생한다 (Phase 33).
 * - 원하는 상태(`target`)를 받아 요소를 맞춘다. 주소나 시작 위치가 바뀌면 `startMs`로 옮기고, `endMs`에 닿으면 멈춘다.
 * - 곡마다 요소를 새로 만들지 않는다. Safari는 사용자 조작으로 한 번 재생한 요소만 뒤이어 재생을 허락한다.
 * - 돌려준 `play`는 클릭 처리기 안에서 바로 재생한다. 자동 재생이 막혔을 때 "음악 켜기"에 쓴다.
 * - 언마운트하면 멈추고 주소를 비운다.
 */
export function useSegmentAudio(target: SegmentTarget | null, handlers: SegmentAudioHandlers) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  /** 렌더 중에는 부르지 않는다 (Effect와 처리기에서만) */
  const getAudio = () => (audioRef.current ??= new Audio())
  /** 지금 구간의 끝을 이미 알렸는지. pause도 timeupdate를 일으켜서 두 번 알리지 않게 막는다 */
  const endedRef = useRef(false)

  const src = target?.src ?? null
  const startMs = target?.startMs ?? 0
  const playing = target?.playing ?? false

  const handleEnd = useEffectEvent(() => {
    if (src === null || endedRef.current) return
    endedRef.current = true
    getAudio().pause()
    handlers.onEnded()
  })
  const handleTimeUpdate = useEffectEvent(() => {
    if (target && getAudio().currentTime * 1000 >= target.endMs) handleEnd()
  })
  // 주소를 비운 뒤의 오류는 우리가 끊은 것이다.
  const handleError = useEffectEvent(() => {
    if (src !== null) handlers.onError()
  })
  const handleBlocked = useEffectEvent(() => handlers.onBlocked())

  useEffect(() => {
    const audio = getAudio()
    const onTimeUpdate = () => handleTimeUpdate()
    const onEnded = () => handleEnd()
    const onError = () => handleError()
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  // 구간을 바꾼다. 아래의 재생 Effect보다 먼저 돈다.
  useEffect(() => {
    const audio = getAudio()
    endedRef.current = false
    if (src === null) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      return
    }
    audio.src = src
    // 불러오기 전이면 브라우저가 이 값을 시작 위치로 쓴다.
    audio.currentTime = startMs / 1000
  }, [src, startMs])

  useEffect(() => {
    if (src === null) return
    const audio = getAudio()
    if (playing) start(audio, handleBlocked)
    else audio.pause()
  }, [src, startMs, playing])

  return {
    play: () => {
      const audio = getAudio()
      if (audio.hasAttribute('src')) start(audio, handlers.onBlocked)
    },
  }
}
