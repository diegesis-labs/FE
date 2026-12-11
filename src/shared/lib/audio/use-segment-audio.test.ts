import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
  const handlers = { onEnded: vi.fn(), onError: vi.fn(), onBlocked: vi.fn() }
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

  it('곡마다 새 요소를 만들지 않고 같은 요소를 쓴다', () => {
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
