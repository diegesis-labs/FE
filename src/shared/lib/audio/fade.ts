/** 크로스페이드와 구간 끝 페이드아웃의 길이 (Phase 35) */
export const FADE_MS = 3000

const CURVE_POINTS = 64

/**
 * `from`에서 `to`로 가는 음량 곡선. 두 곡이 겹칠 때 전체 크기가 줄어 들리지 않게 등전력 곡선을 쓴다:
 * 줄일 때는 cos, 키울 때는 sin. 어느 값에서 시작해도 한 방향으로만 바뀐다.
 */
export function fadeCurve(from: number, to: number, points = CURVE_POINTS): Float32Array {
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i++) {
    const t = ((i / (points - 1)) * Math.PI) / 2
    curve[i] = to < from ? to + (from - to) * Math.cos(t) : from + (to - from) * Math.sin(t)
  }
  // cos(π/2)는 0이 아니라 아주 작은 수다. 끝 값을 정확히 둔다.
  curve[points - 1] = to
  return curve
}

/** 구간 끝까지 `remainingMs` 남았을 때의 음량. Web Audio에 잇기 전에 오디오 요소의 `volume`으로 줄일 때 쓴다 */
export function endVolume(remainingMs: number): number {
  if (remainingMs <= 0) return 0
  if (remainingMs >= FADE_MS) return 1
  return Math.sin(((remainingMs / FADE_MS) * Math.PI) / 2)
}

/** 오디오 요소마다 게인을 하나씩 둔 Web Audio 연결. `gains[i]`가 `elements[i]`의 음량이다 */
export type AudioGraph = { context: AudioContext; gains: GainNode[] }

/**
 * 요소마다 소스 → 게인 → 스피커로 잇는다. Web Audio가 없거나 만들지 못하면 null이다.
 * 한 번 이은 요소는 이 연결로만 소리가 나므로, 요소는 `crossOrigin="anonymous"`로 만들어야 한다.
 */
export function connectGraph(elements: HTMLMediaElement[], volumes: number[]): AudioGraph | null {
  const Context = globalThis.AudioContext as typeof AudioContext | undefined
  if (!Context) return null
  try {
    const context = new Context()
    const gains = elements.map((element, i) => {
      const gain = context.createGain()
      gain.gain.value = volumes[i] ?? 1
      context.createMediaElementSource(element).connect(gain)
      gain.connect(context.destination)
      return gain
    })
    return { context, gains }
  } catch {
    return null
  }
}

/** 예약을 지우고 지금 음량에서 `to`까지 `durationMs` 동안 곡선으로 바꾼다 */
export function rampGain(graph: AudioGraph, index: number, to: number, durationMs: number) {
  const param = graph.gains[index]?.gain
  if (!param) return
  const now = graph.context.currentTime
  const from = param.value
  // 진행 중인 곡선은 시작 시각이 지나 있어서 cancelScheduledValues(now)로 지워지지 않고, 겹쳐 예약하면 오류가 난다.
  // 그래서 모두 지우고, 새 곡선을 지금 값(from)에서 시작해 소리가 튀지 않게 한다.
  param.cancelScheduledValues(0)
  if (durationMs <= 0) {
    param.setValueAtTime(to, now)
    return
  }
  param.setValueCurveAtTime(fadeCurve(from, to), now, durationMs / 1000)
}

/** 예약을 지우고 바로 음량을 정한다 */
export function setGain(graph: AudioGraph, index: number, value: number) {
  const param = graph.gains[index]?.gain
  if (!param) return
  const now = graph.context.currentTime
  param.cancelScheduledValues(0)
  param.setValueAtTime(value, now)
}

/** 지금 음량. 예약한 곡선을 따라 바뀌는 중이면 그 순간의 값이다 */
export function gainValue(graph: AudioGraph, index: number): number {
  return graph.gains[index]?.gain.value ?? 1
}
