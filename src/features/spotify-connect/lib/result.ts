/**
 * Spotify 연결 결과 가운데 홈에서 안내하는 것 (BE docs/API.md 4.13절, Phase 34 B).
 * `denied`(사용자가 동의 화면에서 거절함)는 사용자가 한 일이라 안내하지 않는다.
 */
export type SpotifyResult = 'connected' | 'not_registered' | 'failed'

const RESULTS: readonly string[] = [
  'connected',
  'not_registered',
  'failed',
] satisfies SpotifyResult[]

/** 주소의 `spotify` 쿼리 값을 안내 종류로. 안내하지 않을 값(거절, 모르는 값, 없음)은 null */
export function readSpotifyResult(value: string | null): SpotifyResult | null {
  return value !== null && RESULTS.includes(value) ? (value as SpotifyResult) : null
}
