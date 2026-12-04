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
 * 재생이 구간의 끝을 지나쳤다고 볼 수 있는 폭. `timeupdate`는 약 0.25초 간격이라 끝을 조금 지나서 온다.
 * 이보다 멀리 있으면 재생이 지나친 것이 아니라 사용자가 위치를 옮긴 것이다.
 */
const DRIFT_MS = 1000

/**
 * 구간이 끝나면 멈추고 다음 구간을 잇지 않는다 (BE docs/API.md 4.7절 재생 규칙 2와 같다).
 * 위치를 옮기면 `seeked`보다 `timeupdate`가 먼저 오고 그때 `audio.seeking`은 이미 false라서,
 * `timeupdate`도 옮긴 위치를 받을 수 있다. 그래서 끝이나 시작에서 멀리 떨어진 위치는 `release`다.
 */
export function segmentPlaybackAction(
  segment: SegmentRange,
  currentTimeSeconds: number,
  event: 'timeupdate' | 'seeked',
): SegmentPlaybackAction {
  const ms = currentTimeSeconds * 1000
  if (event === 'seeked') {
    return ms >= segment.start_ms && ms < segment.end_ms ? 'keep' : 'release'
  }
  if (ms < segment.start_ms - DRIFT_MS || ms >= segment.end_ms + DRIFT_MS) return 'release'
  return ms >= segment.end_ms ? 'stop' : 'keep'
}
