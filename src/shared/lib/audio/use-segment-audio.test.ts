import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type SegmentTarget, useSegmentAudio } from './use-segment-audio'

/** jsdom에는 재생이 없다. play·pause·load를 대역으로 두고, 훅이 만든 오디오 요소를 잡는다. */
let elements: HTMLMediaElement[] = []
let playResult: () => Promise<void> = () => Promise.resolve()

beforeEach(() => {
  elements = []
  playResult = () => Promise.resolve()
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    if (!elements.includes(this)) elements.push(this)
    return playResult()
  })
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
})

const audio = () => {
  const element = elements[0]
  if (!element) throw new Error('재생한 오디오 요소가 없다')
  return element
}

const segment = (overrides: Partial<SegmentTarget> = {}): SegmentTarget => ({
  src: 'https://example.com/a.mp3',
  startMs: 42500,
  endMs: 96000,
  playing: true,
  ...overrides,
})

function setup(target: SegmentTarget | null) {
  const handlers = { onStarted: vi.fn(), onEnded: vi.fn(), onError: vi.fn(), onBlocked: vi.fn() }
  const hook = renderHook(
    (props: { target: SegmentTarget | null }) => useSegmentAudio(props.target, handlers),
    {
      initialProps: { target },
    },
  )
  return { ...hook, handlers }
}

const at = (ms: number) => {
  audio().currentTime = ms / 1000
  audio().dispatchEvent(new Event('timeupdate'))
}

describe('useSegmentAudio', () => {
  it('오디오 요소를 CORS(anonymous)로 만든다. Web Audio에 이으려면 필요하다', () => {
    setup(segment())
    expect(audio().crossOrigin).toBe('anonymous')
  })

  it('주소를 주면 구간 시작 위치에서 재생한다', () => {
    setup(segment())
    expect(audio().getAttribute('src')).toBe('https://example.com/a.mp3')
    expect(audio().currentTime).toBe(42.5)
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
  })

  it('구간 끝에 닿으면 멈추고 끝을 한 번만 알린다', () => {
    const { handlers } = setup(segment())
    at(95000)
    expect(handlers.onEnded).not.toHaveBeenCalled()

    at(96000)
    // pause도 timeupdate를 일으킨다
    at(96100)
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
    expect(handlers.onEnded).toHaveBeenCalledTimes(1)
  })

  it('파일이 구간보다 먼저 끝나도 끝을 알린다', () => {
    const { handlers } = setup(segment())
    audio().dispatchEvent(new Event('ended'))
    expect(handlers.onEnded).toHaveBeenCalledTimes(1)
  })

  it('같은 주소라도 구간이 바뀌면 새 시작 위치로 옮기고, 끝을 다시 알릴 수 있다', () => {
    const { rerender, handlers } = setup(segment())
    at(96000)
    rerender({ target: segment({ startMs: 120000, endMs: 150000 }) })
    expect(audio().currentTime).toBe(120)
    at(150000)
    expect(handlers.onEnded).toHaveBeenCalledTimes(2)
  })

  it('Web Audio에 잇기 전에는 곡마다 새 요소를 만들지 않고 같은 요소를 쓴다', () => {
    const { rerender } = setup(segment())
    rerender({ target: segment({ src: 'https://example.com/b.mp3' }) })
    expect(elements).toHaveLength(1)
    expect(audio().getAttribute('src')).toBe('https://example.com/b.mp3')
  })

  it('브라우저가 재생을 막으면 막힘을 알린다', async () => {
    playResult = () => Promise.reject(new DOMException('막힘', 'NotAllowedError'))
    const { handlers } = setup(segment())
    await vi.waitFor(() => expect(handlers.onBlocked).toHaveBeenCalledTimes(1))
    expect(handlers.onError).not.toHaveBeenCalled()
  })

  it('다른 재생이 끼어들어 거절된 것(AbortError)은 알리지 않는다', async () => {
    let rejected = false
    playResult = () => {
      rejected = true
      return Promise.reject(new DOMException('중단', 'AbortError'))
    }
    const { handlers } = setup(segment())
    await vi.waitFor(() => expect(rejected).toBe(true))
    await Promise.resolve()
    expect(handlers.onBlocked).not.toHaveBeenCalled()
    expect(handlers.onError).not.toHaveBeenCalled()
  })

  it('음원을 불러오지 못하면 오류를 알린다', () => {
    const { handlers } = setup(segment())
    audio().dispatchEvent(new Event('error'))
    expect(handlers.onError).toHaveBeenCalledTimes(1)
  })

  it('playing이 false면 멈추고, 다시 true면 그 자리에서 이어 재생한다', () => {
    const { rerender } = setup(segment())
    at(60000)
    rerender({ target: segment({ playing: false }) })
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()

    rerender({ target: segment({ playing: true }) })
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2)
    expect(audio().currentTime).toBe(60)
  })

  it('대상이 없어지면 멈추고 주소를 비운다. 그 뒤의 오류는 알리지 않는다', () => {
    const { rerender, handlers } = setup(segment())
    rerender({ target: null })
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
    expect(audio().hasAttribute('src')).toBe(false)

    audio().dispatchEvent(new Event('error'))
    expect(handlers.onError).not.toHaveBeenCalled()
  })

  it('리더를 떠나면(언마운트) 멈추고 주소를 비운다', () => {
    const { unmount } = setup(segment())
    unmount()
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled()
    expect(audio().hasAttribute('src')).toBe(false)
  })

  it('돌려준 play는 사용자 조작 안에서 바로 재생한다 (자동 재생이 막혔을 때 음악 켜기)', () => {
    const { result } = setup(segment({ playing: false }))
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled()

    result.current.play()
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
  })
})

describe('useSegmentAudio 구간 끝 페이드아웃 (Web Audio 연결 전)', () => {
  it('구간 끝 3초 동안 volume을 줄이고, 새 구간에서 1로 되돌린다', () => {
    const { rerender } = setup(segment())
    audio().dispatchEvent(new Event('playing'))
    at(90000)
    expect(audio().volume).toBe(1)

    at(94500)
    expect(audio().volume).toBeCloseTo(Math.SQRT1_2, 3)

    rerender({ target: segment({ startMs: 120000, endMs: 150000 }) })
    expect(audio().volume).toBe(1)
  })
})

/** 연결과 게인의 예약 호출만 기록하는 Web Audio 대역. 곡선을 예약하면 값은 곡선의 끝 값이 된다 */
class FakeParam {
  value = 1
  curves: { from: number; to: number; duration: number }[] = []
  cancelScheduledValues() {}
  setValueAtTime(value: number) {
    this.value = value
  }
  setValueCurveAtTime(curve: Float32Array, _time: number, duration: number) {
    const from = curve[0] ?? 0
    const to = curve[curve.length - 1] ?? 0
    this.curves.push({ from, to, duration })
    this.value = to
  }
}

let contexts: FakeContext[] = []

class FakeContext {
  state = 'running'
  currentTime = 0
  destination = {}
  gains: { gain: FakeParam; connect: () => void }[] = []
  decks: HTMLMediaElement[] = []
  resume = vi.fn(() => Promise.resolve())
  close = vi.fn(() => Promise.resolve())
  constructor() {
    contexts.push(this)
  }
  createMediaElementSource(element: HTMLMediaElement) {
    this.decks.push(element)
    return { connect: () => {} }
  }
  createGain() {
    const gain = { gain: new FakeParam(), connect: () => {} }
    this.gains.push(gain)
    return gain
  }
}

describe('useSegmentAudio 크로스페이드 (Web Audio 연결 뒤)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('AudioContext', FakeContext)
  })
  afterEach(() => {
    contexts = []
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const graph = () => {
    const context = contexts[0]
    if (!context) throw new Error('Web Audio에 잇지 않았다')
    return context
  }
  const deck = (index: number) => {
    const element = graph().decks[index]
    if (!element) throw new Error(`요소 ${index}가 없다`)
    return element
  }
  const gain = (index: number) => {
    const node = graph().gains[index]
    if (!node) throw new Error(`게인 ${index}가 없다`)
    return node.gain
  }
  const paused = (element: HTMLMediaElement) =>
    vi.mocked(HTMLMediaElement.prototype.pause).mock.contexts.includes(element)
  const fire = (element: HTMLMediaElement, type: string) => element.dispatchEvent(new Event(type))

  /** 첫 곡을 틀고, 넘김 처리기처럼 unlock을 부른 뒤, 첫 곡이 소리를 내기 시작한 상태 */
  function playing() {
    const hook = setup(segment())
    act(() => hook.result.current.unlock())
    fire(deck(0), 'playing')
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear()
    vi.mocked(HTMLMediaElement.prototype.play).mockClear()
    return hook
  }
  const next = (src: string, overrides: Partial<SegmentTarget> = {}) => ({
    target: segment({
      src: `https://example.com/${src}.mp3`,
      startMs: 10000,
      endMs: 40000,
      ...overrides,
    }),
  })

  it('unlock은 Web Audio에 두 요소를 잇고 깨우며, 쉬는 요소를 한 번 재생·멈춤한다', () => {
    const { result } = setup(segment())
    act(() => result.current.unlock())

    expect(graph().decks).toHaveLength(2)
    expect(graph().resume).toHaveBeenCalled()
    expect(gain(0).value).toBe(1)
    expect(gain(1).value).toBe(0)
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.contexts).toContain(deck(1))
    expect(paused(deck(1))).toBe(true)

    act(() => result.current.unlock())
    expect(graph().decks).toHaveLength(2)
  })

  it('재생 중에 구간이 바뀌면 다른 요소로 받고, 다음 곡이 소리를 내면 3초 동안 넘어간다', () => {
    const { rerender } = playing()
    rerender(next('b'))

    expect(deck(1).getAttribute('src')).toBe('https://example.com/b.mp3')
    expect(deck(1).currentTime).toBe(10)
    expect(gain(1).value).toBe(0)
    expect(deck(0).getAttribute('src')).toBe('https://example.com/a.mp3')
    expect(paused(deck(0))).toBe(false)
    // 다음 곡을 불러오는 동안 앞 곡은 줄지 않는다
    expect(gain(0).curves).toHaveLength(0)

    fire(deck(1), 'playing')
    expect(gain(1).curves).toEqual([{ from: 0, to: 1, duration: 3 }])
    expect(gain(0).curves).toEqual([{ from: 1, to: 0, duration: 3 }])

    vi.advanceTimersByTime(3000)
    expect(paused(deck(0))).toBe(true)
    expect(deck(0).hasAttribute('src')).toBe(false)
  })

  it('줄어드는 앞 곡의 구간 끝·오류는 알리지 않는다', () => {
    const { rerender, handlers } = playing()
    rerender(next('b'))
    fire(deck(1), 'playing')

    deck(0).currentTime = 96
    fire(deck(0), 'timeupdate')
    fire(deck(0), 'ended')
    fire(deck(0), 'error')

    expect(handlers.onEnded).not.toHaveBeenCalled()
    expect(handlers.onError).not.toHaveBeenCalled()
  })

  it('넘어가는 중에 대상이 없어지면(Spotify, 곡 없음) 두 곡을 바로 멈춘다', () => {
    const { rerender } = playing()
    rerender(next('b'))
    fire(deck(1), 'playing')

    rerender({ target: null })
    expect(paused(deck(0))).toBe(true)
    expect(paused(deck(1))).toBe(true)
    expect(deck(0).hasAttribute('src')).toBe(false)
    expect(deck(1).hasAttribute('src')).toBe(false)
  })

  it('넘어가는 중에 일시정지하면 두 곡을 바로 멈추고, 다시 재생하면 다음 곡만 원래 음량으로 튼다', () => {
    const { rerender } = playing()
    rerender(next('b'))
    fire(deck(1), 'playing')

    rerender(next('b', { playing: false }))
    expect(paused(deck(0))).toBe(true)
    expect(paused(deck(1))).toBe(true)
    expect(deck(0).hasAttribute('src')).toBe(false)
    expect(gain(1).value).toBe(1)

    vi.mocked(HTMLMediaElement.prototype.play).mockClear()
    rerender(next('b'))
    expect(vi.mocked(HTMLMediaElement.prototype.play).mock.contexts).toEqual([deck(1)])
  })

  it('넘어가는 중에 또 바뀌면 줄어들던 곡을 바로 멈추고, 커지던 곡에서 다시 넘어간다', () => {
    const { rerender } = playing()
    rerender(next('b'))
    fire(deck(1), 'playing')
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear()

    rerender(next('c'))
    expect(deck(0).getAttribute('src')).toBe('https://example.com/c.mp3')
    expect(paused(deck(1))).toBe(false)

    fire(deck(0), 'playing')
    expect(gain(0).curves.at(-1)).toEqual({ from: 0, to: 1, duration: 3 })
    expect(gain(1).curves.at(-1)).toMatchObject({ to: 0, duration: 3 })
  })

  it('다음 곡을 불러오는 중에 또 바뀌면 그 곡만 바꾸고 앞 곡은 계속 들린다', () => {
    const { rerender } = playing()
    rerender(next('b'))
    rerender(next('c'))

    expect(deck(1).getAttribute('src')).toBe('https://example.com/c.mp3')
    expect(deck(0).getAttribute('src')).toBe('https://example.com/a.mp3')
    expect(paused(deck(0))).toBe(false)

    fire(deck(1), 'playing')
    expect(gain(0).curves).toEqual([{ from: 1, to: 0, duration: 3 }])
  })

  it('앞 곡이 소리를 내지 않으면(일시정지 뒤) 크로스페이드 없이 같은 요소로 바로 시작한다', () => {
    const { rerender } = playing()
    rerender({ target: segment({ playing: false }) })
    rerender(next('b'))

    expect(deck(0).getAttribute('src')).toBe('https://example.com/b.mp3')
    expect(gain(0).value).toBe(1)
    expect(deck(1).hasAttribute('src')).toBe(false)
  })

  it('다음 곡을 불러오는 동안에도 앞 곡은 구간 끝 3초 전부터 줄고, 끝에서 알리지 않고 멈춘다', () => {
    const { rerender, handlers } = playing()
    rerender(next('b'))

    deck(0).currentTime = 93
    fire(deck(0), 'timeupdate')
    expect(gain(0).curves).toEqual([{ from: 1, to: 0, duration: 3 }])

    deck(0).currentTime = 96
    fire(deck(0), 'timeupdate')
    expect(paused(deck(0))).toBe(true)
    expect(deck(0).hasAttribute('src')).toBe(false)
    expect(handlers.onEnded).not.toHaveBeenCalled()
    expect(deck(1).getAttribute('src')).toBe('https://example.com/b.mp3')
  })

  it('크로스페이드를 시작할 때 앞 곡의 구간 끝이 3초 안이면 그 안에 줄인다', () => {
    const { rerender } = playing()
    deck(0).currentTime = 94.5
    rerender(next('b'))
    fire(deck(1), 'playing')

    expect(gain(0).curves.at(-1)).toEqual({ from: 1, to: 0, duration: 1.5 })
    expect(gain(1).curves.at(-1)).toEqual({ from: 0, to: 1, duration: 3 })
  })

  it('줄어드는 앞 곡이 구간 끝에 닿으면 바로 멈춘다', () => {
    const { rerender } = playing()
    rerender(next('b'))
    fire(deck(1), 'playing')
    vi.mocked(HTMLMediaElement.prototype.pause).mockClear()

    deck(0).currentTime = 96
    fire(deck(0), 'timeupdate')
    expect(paused(deck(0))).toBe(true)
    expect(deck(0).hasAttribute('src')).toBe(false)
  })

  it('구간 끝 3초 전부터 음량을 0으로 줄이고, 끝에서 멈춘 뒤 한 번 알린다', () => {
    const { handlers } = playing()
    deck(0).currentTime = 90
    fire(deck(0), 'timeupdate')
    expect(gain(0).curves).toHaveLength(0)

    deck(0).currentTime = 93
    fire(deck(0), 'timeupdate')
    deck(0).currentTime = 94
    fire(deck(0), 'timeupdate')
    expect(gain(0).curves).toEqual([{ from: 1, to: 0, duration: 3 }])

    deck(0).currentTime = 96
    fire(deck(0), 'timeupdate')
    expect(paused(deck(0))).toBe(true)
    expect(handlers.onEnded).toHaveBeenCalledTimes(1)
  })

  it('구간이 3초보다 짧으면 남은 시간 동안 줄인다', () => {
    const hook = setup(segment({ startMs: 42500, endMs: 44000 }))
    act(() => hook.result.current.unlock())
    fire(deck(0), 'playing')
    deck(0).currentTime = 42.5
    fire(deck(0), 'timeupdate')

    expect(gain(0).curves).toEqual([{ from: 1, to: 0, duration: 1.5 }])
  })
})

describe('useSegmentAudio — 반응 기록에 쓰는 시작·끝·위치 (Phase 38)', () => {
  const sound = () => audio().dispatchEvent(new Event('playing'))

  it('구간이 처음 소리를 내면 시작을 그때의 위치로 한 번 알린다', () => {
    const { handlers } = setup(segment())
    expect(handlers.onStarted).not.toHaveBeenCalled()

    sound()
    expect(handlers.onStarted).toHaveBeenCalledTimes(1)
    expect(handlers.onStarted).toHaveBeenCalledWith(42500)
  })

  it('일시정지 뒤 다시 재생해 소리를 내도 시작을 다시 알리지 않는다', () => {
    const { rerender, handlers } = setup(segment())
    sound()
    at(60000)
    rerender({ target: segment({ playing: false }) })
    rerender({ target: segment({ playing: true }) })
    sound()

    expect(handlers.onStarted).toHaveBeenCalledTimes(1)
  })

  it('구간이 바뀌면 새 구간이 소리를 낼 때 다시 알린다', () => {
    const { rerender, handlers } = setup(segment())
    sound()
    rerender({ target: segment({ src: 'https://example.com/b.mp3', startMs: 1000, endMs: 30000 }) })
    sound()

    expect(handlers.onStarted).toHaveBeenCalledTimes(2)
    expect(handlers.onStarted).toHaveBeenLastCalledWith(1000)
  })

  it('구간 끝을 알릴 때 그때의 위치(곡 전체 기준, 정수)를 준다', () => {
    const { handlers } = setup(segment())
    at(96000.6)

    expect(handlers.onEnded).toHaveBeenCalledWith(96000)
  })

  it('position은 지금 곡의 재생 위치를 곡 전체 기준 정수(ms)로 주고, 곡이 없으면 null이다', () => {
    const { result, rerender } = setup(segment())
    at(58200.9)
    expect(result.current.position()).toBe(58200)

    rerender({ target: null })
    expect(result.current.position()).toBeNull()
  })
})
