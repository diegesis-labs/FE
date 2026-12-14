import { useEffect, useEffectEvent, useRef } from 'react'

import {
  type AudioGraph,
  connectGraph,
  endVolume,
  FADE_MS,
  gainValue,
  rampGain,
  setGain,
} from './fade'

/** 재생할 구간과 재생 여부. 주소가 없으면 대상 자체를 null로 준다. */
export type SegmentTarget = {
  src: string
  startMs: number
  endMs: number
  playing: boolean
}

type SegmentAudioHandlers = {
  /** 지금 구간이 처음 소리를 냈다. 구간마다 한 번이며 일시정지 뒤 다시 재생은 알리지 않는다. 그때의 위치(곡 전체 기준 ms)를 준다 */
  onStarted?: (positionMs: number) => void
  /** 구간 끝(`endMs`)에 닿았거나 파일이 먼저 끝났다. 멈춘 뒤에 한 번 부른다. 그때의 위치(곡 전체 기준 ms)를 준다 */
  onEnded: (positionMs: number) => void
  /** 음원을 불러오지 못했다 (주소 만료, 네트워크) */
  onError: () => void
  /** 브라우저가 사용자 조작 없는 재생을 막았다 */
  onBlocked: () => void
}

type Deck = 0 | 1

/** 오디오 요소 두 개와 크로스페이드 상태. 처리기·타이머·Effect가 함께 보므로 ref 하나에 둔다 */
type Decks = {
  elements: [HTMLAudioElement, HTMLAudioElement]
  /** 지금 곡(화면이 그리는 곡)의 요소 */
  active: Deck
  /** 요소마다 지금 주소로 소리를 내는 중인지 (`playing`을 받았고 아직 멈추지 않음) */
  sounding: [boolean, boolean]
  /** Web Audio 연결. 사용자 조작 안에서 `unlock`이 처음 만든다. 없으면 크로스페이드 없이 요소 하나로 바꾼다 */
  graph: AudioGraph | null
  /** 다음 곡이 소리를 내기 시작하면 줄일 앞 곡 */
  from: Deck | null
  /** 줄이는 중인 앞 곡과 그 곡을 멈출 타이머 */
  fading: { deck: Deck; timer: ReturnType<typeof setTimeout> } | null
  /** 요소마다 지금 주소의 구간 끝(ms). 앞 곡이 되어도 이 끝을 넘겨 틀지 않는다 */
  ends: [number, number]
  /** 요소마다 구간 끝 페이드아웃을 예약했는지 (Web Audio) */
  endFading: [boolean, boolean]
  /** 지금 구간의 끝을 이미 알렸는지. pause도 timeupdate를 일으켜서 두 번 알리지 않게 막는다 */
  ended: boolean
  /** 지금 구간의 시작을 이미 알렸는지 (Phase 38) */
  started: boolean
}

function createElement() {
  const element = new Audio()
  // Web Audio에 이으려면 CORS로 받아야 한다. 음원 저장소는 FE 출처를 허용한다 (BE API.md 4.7절).
  element.crossOrigin = 'anonymous'
  return element
}

function createDecks(): Decks {
  return {
    elements: [createElement(), createElement()],
    active: 0,
    sounding: [false, false],
    graph: null,
    from: null,
    fading: null,
    ends: [Infinity, Infinity],
    endFading: [false, false],
    ended: false,
    started: false,
  }
}

const other = (deck: Deck): Deck => (deck === 0 ? 1 : 0)

function start(audio: HTMLAudioElement, onBlocked: () => void) {
  audio.play().catch((error: unknown) => {
    // AbortError는 새 주소나 pause가 앞 재생을 끊은 것이라 알릴 일이 아니다.
    // 불러오기 실패(NotSupportedError)는 error 이벤트로 따로 알린다.
    if (error instanceof DOMException && error.name === 'NotAllowedError') onBlocked()
  })
}

function setVolume(decks: Decks, deck: Deck, value: number) {
  if (decks.graph) setGain(decks.graph, deck, value)
  else decks.elements[deck].volume = value
}

/** 요소를 쉬게 한다: 멈추고 주소를 비운다. Web Audio에서는 음량을 0으로 둬서 다음에 받을 곡이 0에서 시작한다 */
function retire(decks: Decks, deck: Deck) {
  if (decks.fading?.deck === deck) {
    clearTimeout(decks.fading.timer)
    decks.fading = null
  }
  if (decks.from === deck) decks.from = null
  decks.sounding[deck] = false
  decks.endFading[deck] = false
  const element = decks.elements[deck]
  element.pause()
  element.removeAttribute('src')
  element.load()
  if (decks.graph) setGain(decks.graph, deck, 0)
}

/** iOS 17 이상 Safari: Web Audio로 내는 소리가 무음 스위치에 꺼지지 않게 한다 */
/** 구간 끝(파일이 더 짧으면 파일 끝)까지 남은 시간 */
function remainingMs(decks: Decks, deck: Deck) {
  const element = decks.elements[deck]
  const fileEnd = Number.isFinite(element.duration) ? element.duration * 1000 : Infinity
  return Math.min(decks.ends[deck], fileEnd) - element.currentTime * 1000
}

/** 요소의 재생 위치(곡 전체 기준, 정수 ms) */
const positionOf = (element: HTMLAudioElement) => Math.floor(element.currentTime * 1000)

/** 구간 끝이 페이드 길이 안으로 들어왔으면 한 번만 0까지 줄이는 곡선을 예약한다 (Web Audio) */
function fadeBeforeEnd(decks: Decks, deck: Deck) {
  const remaining = remainingMs(decks, deck)
  if (!decks.graph || remaining > FADE_MS || decks.endFading[deck]) return
  decks.endFading[deck] = true
  rampGain(decks.graph, deck, 0, remaining)
}

function preferPlaybackSession() {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
  if (session) session.type = 'playback'
}

/**
 * 오디오 요소 두 개로 곡의 구간을 재생한다 (Phase 33, 35).
 * - 원하는 상태(`target`)를 받아 요소를 맞춘다. 주소나 시작 위치가 바뀌면 `startMs`로 옮기고, `endMs`에 닿으면 멈춘다.
 * - 구간 끝 3초 동안 음량을 줄인다. Web Audio에 잇기 전에는 요소의 `volume`으로 줄인다(iOS는 `volume`을 못 바꿔 끝에서 멈춘다).
 * - Web Audio에 이은 뒤 재생 중에 구간이 바뀌면 쉬는 요소로 받고, 그 곡이 소리를 내면 3초 동안 크로스페이드한다.
 *   대상이 없어지면(Spotify 곡, 곡 없음), 일시정지·막힘이면 두 곡을 바로 멈춘다(BE API.md 4.7절 재생 규칙 4번).
 * - 줄어드는 앞 곡의 끝·오류는 알리지 않는다. 지금 곡의 것만 알린다.
 * - `unlock`은 사용자 조작 처리기 안에서 부른다. Web Audio를 잇고 깨우며, 쉬는 요소를 깨워 둔다.
 *   Safari는 사용자 조작으로 한 번 재생한 요소만 뒤이어 재생을 허락한다. 그래서 곡마다 요소를 새로 만들지 않는다.
 * - 돌려준 `play`는 클릭 처리기 안에서 바로 재생한다. 자동 재생이 막혔을 때 "음악 켜기"에 쓴다.
 * - 언마운트하면 멈추고 주소를 비운다.
 */
export function useSegmentAudio(target: SegmentTarget | null, handlers: SegmentAudioHandlers) {
  const decksRef = useRef<Decks | null>(null)
  /** 렌더 중에는 부르지 않는다 (Effect와 처리기에서만) */
  const getDecks = () => (decksRef.current ??= createDecks())

  const src = target?.src ?? null
  const startMs = target?.startMs ?? 0
  const playing = target?.playing ?? false

  const handleEnd = useEffectEvent((deck: Deck) => {
    const decks = getDecks()
    if (src === null || deck !== decks.active || decks.ended) return
    decks.ended = true
    decks.sounding[deck] = false
    const element = decks.elements[deck]
    element.pause()
    handlers.onEnded(positionOf(element))
  })
  const handleTimeUpdate = useEffectEvent((deck: Deck) => {
    const decks = getDecks()
    const element = decks.elements[deck]
    if (deck !== decks.active) {
      // 앞 곡(다음 곡을 기다리거나 줄어드는 중)도 구간 끝을 넘겨 틀지 않는다. 끝은 알리지 않는다.
      if (decks.from !== deck && decks.fading?.deck !== deck) return
      if (element.currentTime * 1000 >= decks.ends[deck]) retire(decks, deck)
      else if (decks.from === deck && decks.sounding[deck]) fadeBeforeEnd(decks, deck)
      return
    }
    if (!target) return
    if (element.currentTime * 1000 >= target.endMs) {
      handleEnd(deck)
      return
    }
    if (!target.playing || !decks.sounding[deck]) return
    if (decks.graph) {
      fadeBeforeEnd(decks, deck)
      return
    }
    const remaining = remainingMs(decks, deck)
    if (remaining <= FADE_MS) element.volume = endVolume(remaining)
  })
  /** 지금 대상의 구간 끝. 구간을 바꾸는 Effect가 요소에 적어 둔다 */
  const targetEnd = useEffectEvent(() => target?.endMs ?? Infinity)
  // 주소를 비운 뒤의 오류는 우리가 끊은 것이다.
  const handleError = useEffectEvent((deck: Deck) => {
    if (src !== null && deck === getDecks().active) handlers.onError()
  })
  const handleBlocked = useEffectEvent(() => handlers.onBlocked())
  /** 다음 곡이 소리를 내기 시작했다. 기다리던 앞 곡이 있으면 크로스페이드한다 */
  const handlePlaying = useEffectEvent((deck: Deck) => {
    const decks = getDecks()
    decks.sounding[deck] = true
    if (src !== null && deck === decks.active && !decks.started) {
      decks.started = true
      handlers.onStarted?.(positionOf(decks.elements[deck]))
    }
    const from = decks.from
    if (!decks.graph || deck !== decks.active || from === null) return
    decks.from = null
    // 앞 곡의 구간 끝이 페이드 길이보다 가까우면 그 안에 줄인다.
    const outMs = Math.max(0, Math.min(FADE_MS, remainingMs(decks, from)))
    rampGain(decks.graph, deck, 1, FADE_MS)
    rampGain(decks.graph, from, 0, outMs)
    const timer = setTimeout(() => {
      if (decks.fading?.timer === timer) retire(decks, from)
    }, outMs)
    decks.fading = { deck: from, timer }
  })

  useEffect(() => {
    const decks = getDecks()
    const removers = decks.elements.map((element, index) => {
      const deck = index as Deck
      const listeners: [string, () => void][] = [
        ['timeupdate', () => handleTimeUpdate(deck)],
        ['ended', () => handleEnd(deck)],
        ['error', () => handleError(deck)],
        ['playing', () => handlePlaying(deck)],
        [
          'pause',
          () => {
            decks.sounding[deck] = false
          },
        ],
      ]
      listeners.forEach(([type, listener]) => element.addEventListener(type, listener))
      return () =>
        listeners.forEach(([type, listener]) => element.removeEventListener(type, listener))
    })
    return () => {
      removers.forEach((remove) => remove())
      retire(decks, 0)
      retire(decks, 1)
      void decks.graph?.context.close().catch(() => {})
      // 다시 마운트되면(Strict Mode) 새 요소로 시작한다. 한 번 Web Audio에 이은 요소는 다른 연결에 이을 수 없다.
      decksRef.current = null
    }
  }, [])

  // 구간을 바꾼다. 아래의 재생 Effect보다 먼저 돈다.
  useEffect(() => {
    const decks = getDecks()
    decks.ended = false
    decks.started = false
    if (src === null) {
      retire(decks, 0)
      retire(decks, 1)
      return
    }
    const current = decks.active
    let deck: Deck
    if (decks.graph && decks.sounding[current]) {
      // 크로스페이드: 쉬는 요소로 받고, 그 곡이 소리를 내면(handlePlaying) 넘어간다.
      deck = other(current)
      retire(decks, deck)
      decks.from = current
      decks.active = deck
    } else if (decks.graph && decks.from !== null) {
      // 다음 곡을 불러오는 중에 또 바뀌었다. 그 곡만 바꾸고, 앞 곡은 계속 들린다.
      deck = current
      decks.sounding[deck] = false
    } else {
      // 앞에 소리 나는 곡이 없다. 같은 요소로 바로 바꾼다.
      deck = current
      retire(decks, other(current))
      decks.sounding[deck] = false
      setVolume(decks, deck, 1)
    }
    decks.ends[deck] = targetEnd()
    decks.endFading[deck] = false
    const element = decks.elements[deck]
    element.src = src
    // 불러오기 전이면 브라우저가 이 값을 시작 위치로 쓴다.
    element.currentTime = startMs / 1000
  }, [src, startMs])

  useEffect(() => {
    if (src === null) return
    const decks = getDecks()
    const deck = decks.active
    if (playing) {
      if (decks.graph && decks.graph.context.state !== 'running') {
        void decks.graph.context.resume().catch(() => {})
      }
      start(decks.elements[deck], handleBlocked)
      return
    }
    // 넘어가는 중이어도 모두 바로 멈춘다. 다시 재생하면 지금 곡만 튼다.
    if (decks.fading) retire(decks, decks.fading.deck)
    if (decks.from !== null) retire(decks, decks.from)
    decks.sounding[deck] = false
    decks.elements[deck].pause()
    if (decks.graph) {
      // 구간 끝에서 줄이던 중이면 그 음량을 두고, 다시 재생하면 남은 시간 동안 이어 줄인다.
      setGain(decks.graph, deck, decks.endFading[deck] ? gainValue(decks.graph, deck) : 1)
      decks.endFading[deck] = false
    }
  }, [src, startMs, playing])

  /** 사용자 조작 처리기 안에서 부른다. Web Audio를 처음이면 잇고, 깨우고, 쉬는 요소를 깨워 둔다 */
  const unlock = () => {
    const decks = getDecks()
    if (!decks.graph) {
      const current = decks.active
      decks.graph = connectGraph(
        decks.elements,
        decks.elements.map((element, deck) => (deck === current ? element.volume : 0)),
      )
      if (!decks.graph) return
      decks.elements.forEach((element) => {
        element.volume = 1
      })
      preferPlaybackSession()
    }
    void decks.graph.context.resume().catch(() => {})
    decks.elements.forEach((element, index) => {
      if (index === decks.active || decks.sounding[index] || decks.fading?.deck === index) return
      // 음량이 0이라 들리지 않는다. Safari가 이 요소의 뒤이은 재생을 막지 않게 사용자 조작 안에서 한 번 재생한다.
      element.play().catch(() => {})
      element.pause()
    })
  }

  return {
    play: () => {
      unlock()
      const decks = getDecks()
      const element = decks.elements[decks.active]
      if (element.hasAttribute('src')) start(element, handlers.onBlocked)
    },
    unlock,
    /** 지금 곡의 재생 위치(곡 전체 기준, 정수 ms). 곡이 없으면 null. 처리기에서만 부른다 */
    position: () => {
      const decks = getDecks()
      const element = decks.elements[decks.active]
      return element.hasAttribute('src') ? positionOf(element) : null
    },
  }
}
