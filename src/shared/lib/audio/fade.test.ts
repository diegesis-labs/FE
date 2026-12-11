import { afterEach, describe, expect, it, vi } from 'vitest'

import { connectGraph, endVolume, FADE_MS, fadeCurve, rampGain, setGain } from './fade'

/** jsdom에는 Web Audio가 없다. 연결과 게인의 예약 호출만 기록하는 대역 */
class FakeParam {
  value = 1
  calls: unknown[][] = []
  cancelScheduledValues(time: number) {
    this.calls.push(['cancel', time])
  }
  setValueAtTime(value: number, time: number) {
    this.value = value
    this.calls.push(['set', value, time])
  }
  setValueCurveAtTime(curve: Float32Array, time: number, duration: number) {
    this.value = curve[curve.length - 1] ?? this.value
    this.calls.push(['curve', curve[0], curve[curve.length - 1], time, duration])
  }
}

let contexts: FakeContext[] = []

class FakeContext {
  currentTime = 12
  destination = { name: 'destination' }
  links: [unknown, unknown][] = []
  gains: { gain: FakeParam; connect: (to: unknown) => void }[] = []
  sources: HTMLMediaElement[] = []
  constructor() {
    contexts.push(this)
  }
  createMediaElementSource(element: HTMLMediaElement) {
    this.sources.push(element)
    const source = { connect: (to: unknown) => this.links.push([source, to]) }
    return source
  }
  createGain() {
    const gain = { gain: new FakeParam(), connect: (to: unknown) => this.links.push([gain, to]) }
    this.gains.push(gain)
    return gain
  }
}

afterEach(() => {
  contexts = []
  vi.unstubAllGlobals()
})

describe('fadeCurve', () => {
  it('줄이는 곡선은 시작 값에서 끝 값으로 끝나고, 가운데는 등전력(cos)이다', () => {
    const curve = fadeCurve(1, 0, 65)
    expect(curve[0]).toBeCloseTo(1)
    expect(curve[64]).toBeCloseTo(0)
    expect(curve[32]).toBeCloseTo(Math.SQRT1_2, 3)
  })

  it('키우는 곡선은 가운데가 등전력(sin)이다', () => {
    const curve = fadeCurve(0, 1, 65)
    expect(curve[0]).toBeCloseTo(0)
    expect(curve[64]).toBeCloseTo(1)
    expect(curve[32]).toBeCloseTo(Math.SQRT1_2, 3)
  })

  it('중간 음량에서 시작해도 그 값에서 끝 값까지 한 방향으로만 바뀐다', () => {
    const curve = Array.from(fadeCurve(0.4, 0))
    expect(curve[0]).toBeCloseTo(0.4)
    expect(curve.at(-1)).toBeCloseTo(0)
    curve.slice(1).forEach((value, i) => expect(value).toBeLessThanOrEqual(curve[i] ?? 1))
  })
})

describe('endVolume', () => {
  it('구간 끝까지 남은 시간이 페이드 길이보다 길면 1, 끝에서 0이다', () => {
    expect(endVolume(FADE_MS + 500)).toBe(1)
    expect(endVolume(FADE_MS)).toBeCloseTo(1)
    expect(endVolume(0)).toBe(0)
    expect(endVolume(-100)).toBe(0)
  })

  it('가운데는 등전력으로 줄어든다', () => {
    expect(endVolume(FADE_MS / 2)).toBeCloseTo(Math.SQRT1_2, 3)
  })
})

describe('connectGraph', () => {
  const elements = () => [new Audio(), new Audio()]

  it('Web Audio가 없으면 null이다', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(connectGraph(elements(), [1, 0])).toBeNull()
  })

  it('요소마다 게인을 거쳐 스피커로 잇고, 처음 음량을 정한다', () => {
    vi.stubGlobal('AudioContext', FakeContext)
    const [a, b] = elements()
    const graph = connectGraph([a!, b!], [0.5, 0])
    const context = contexts[0]!

    expect(graph).not.toBeNull()
    expect(context.sources).toEqual([a, b])
    expect(context.links.filter(([, to]) => to === context.destination)).toHaveLength(2)
    expect(context.gains.map((g) => g.gain.value)).toEqual([0.5, 0])
  })

  it('만들다 실패하면 null이다', () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          throw new Error('지원 안 함')
        }
      },
    )
    expect(connectGraph(elements(), [1, 0])).toBeNull()
  })
})

describe('rampGain, setGain', () => {
  it('rampGain은 진행 중인 것까지 예약을 모두 지우고 지금 음량에서 목표까지 곡선을 예약한다', () => {
    vi.stubGlobal('AudioContext', FakeContext)
    const graph = connectGraph([new Audio(), new Audio()], [1, 0])!
    const param = contexts[0]!.gains[0]!.gain
    param.calls = []

    rampGain(graph, 0, 0, 1500)

    expect(param.calls[0]).toEqual(['cancel', 0])
    expect(param.calls[1]?.[0]).toBe('curve')
    expect(param.calls[1]?.[1]).toBeCloseTo(1)
    expect(param.calls[1]?.[2]).toBeCloseTo(0)
    expect(param.calls[1]?.slice(3)).toEqual([12, 1.5])
  })

  it('rampGain의 길이가 0 이하면 바로 목표 값으로 둔다', () => {
    vi.stubGlobal('AudioContext', FakeContext)
    const graph = connectGraph([new Audio(), new Audio()], [1, 0])!
    const param = contexts[0]!.gains[0]!.gain
    param.calls = []

    rampGain(graph, 0, 0, 0)

    expect(param.calls).toEqual([
      ['cancel', 0],
      ['set', 0, 12],
    ])
  })

  it('setGain은 예약을 지우고 바로 값을 둔다', () => {
    vi.stubGlobal('AudioContext', FakeContext)
    const graph = connectGraph([new Audio(), new Audio()], [1, 0])!
    const param = contexts[0]!.gains[1]!.gain
    param.calls = []

    setGain(graph, 1, 1)

    expect(param.calls).toEqual([
      ['cancel', 0],
      ['set', 1, 12],
    ])
  })
})
