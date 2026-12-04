type SegmentRange = { start_ms: number; end_ms: number }

/**
 * 구간 듣기에서 오디오 이벤트를 받았을 때 할 일.
 * - `keep`: 계속 듣는다
 * - `stop`: 구간의 끝에 닿았다. 재생을 멈추고 구간 듣기를 끝낸다
 * - `release`: 사용자가 구간 밖으로 옮겼다. 재생은 그대로 두고 구간 듣기만 끝낸다
 */
export type SegmentPlaybackAction = 'keep' | 'stop' | 'release'

/** `audio.currentTime`(초)으로 옮길 구간의 시작 */
export const segmentStartSeconds = (segment: SegmentRange) => segment.start_ms / 1000

/**
 * `timeupdate`는 약 0.25초 간격으로 오므로 끝을 조금 지나서 멈출 수 있다 (phase 28 설계).
 * 구간이 끝나면 멈추고 다음 구간을 잇지 않는다 (BE docs/API.md 4.7절 재생 규칙 2와 같다).
 */
export function segmentPlaybackAction(
  segment: SegmentRange,
  currentTimeSeconds: number,
  event: 'timeupdate' | 'seeked',
): SegmentPlaybackAction {
  const ms = currentTimeSeconds * 1000
  if (event === 'timeupdate') return ms >= segment.end_ms ? 'stop' : 'keep'
  return ms >= segment.start_ms && ms < segment.end_ms ? 'keep' : 'release'
}
