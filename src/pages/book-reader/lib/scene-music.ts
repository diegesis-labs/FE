import type { Candidate, CandidateSegment, PositionResponse } from '@/entities/recommendation'
import type { SegmentTarget } from '@/shared/lib/audio'

import type { PageRange } from './paginate'

/**
 * 리더 음악의 재생 상태와 규칙 (Phase 33, BE docs/API.md 4.7절 "프론트엔드의 재생 규칙").
 * 이 phase는 우리 음원(`embedding`)만 튼다. `designated`(Spotify)는 틀 수 없는 후보로 보고 건너뛴다(규칙 1·2).
 * 다음 phase가 `designated`와 D-73(끝난 지정 곡의 ID를 계속 보내기)을 여기에 더한다.
 */

/** 우리 음원으로 틀 수 있는 후보: `embedding`이고 주소와 구간이 있다 */
export type PlayableCandidate = Candidate & {
  track: Candidate['track'] & { audio_url: string; segment: CandidateSegment }
}

export type MusicState =
  | { status: 'idle' }
  | {
      /** playing: 재생 중, paused: 사용자가 멈춤, blocked: 브라우저가 자동 재생을 막아 "음악 켜기"를 기다림 */
      status: 'playing' | 'paused' | 'blocked'
      candidate: PlayableCandidate
      /** 같은 응답의 틀 수 있는 후보들. 음원을 못 불러오면 여기서 다음 후보를 고른다 */
      candidates: PlayableCandidate[]
      /** 이미 틀어 본 후보의 ID */
      tried: string[]
    }

/** 곡 없음: 처음, 구간 끝, 틀 후보 없음, 모두 실패 */
export const IDLE: MusicState = { status: 'idle' }

/** 0 이상 1 미만의 수 (`Math.random`). 테스트에서 고정한다 */
type Random = () => number

/** 미리 받은 응답의 주소가 이 시간 안에 만료되면 쓰지 않는다 */
const EXPIRY_MARGIN_MS = 5 * 60_000

function isPlayable(candidate: Candidate): candidate is PlayableCandidate {
  return (
    candidate.selection_reason === 'embedding' &&
    candidate.track.audio_url !== null &&
    candidate.track.segment !== null
  )
}

function pick(candidates: PlayableCandidate[], tried: string[], random: Random) {
  const rest = candidates.filter((c) => !tried.includes(c.recommendation_id))
  if (rest.length === 0) return undefined
  return rest[Math.min(Math.floor(random() * rest.length), rest.length - 1)]
}

/** 위치 알림 응답을 적용한다. `keep`은 그대로, `play`는 틀 수 있는 후보 가운데 무작위 하나 */
export function applyResponse(
  state: MusicState,
  response: PositionResponse,
  random: Random,
): MusicState {
  if (response.action === 'keep') return state
  const candidates = response.candidates.filter(isPlayable)
  const candidate = pick(candidates, [], random)
  if (!candidate) return IDLE
  return { status: 'playing', candidate, candidates, tried: [candidate.recommendation_id] }
}

/** 구간이 끝났다. 다음 후보를 잇지 않는다 (규칙 3) */
export function segmentEnded(state: MusicState): MusicState {
  return state.status === 'idle' ? state : IDLE
}

/** 음원을 불러오지 못했다. 아직 틀지 않은 후보로 넘어가고, 없으면 곡 없음 */
export function segmentFailed(state: MusicState, random: Random): MusicState {
  if (state.status === 'idle') return IDLE
  const candidate = pick(state.candidates, state.tried, random)
  if (!candidate) return IDLE
  return {
    ...state,
    status: 'playing',
    candidate,
    tried: [...state.tried, candidate.recommendation_id],
  }
}

export function pause(state: MusicState): MusicState {
  return state.status === 'playing' ? { ...state, status: 'paused' } : state
}

export function resume(state: MusicState): MusicState {
  return state.status === 'paused' || state.status === 'blocked'
    ? { ...state, status: 'playing' }
    : state
}

/** 브라우저가 자동 재생을 막았다 */
export function blocked(state: MusicState): MusicState {
  return state.status === 'playing' ? { ...state, status: 'blocked' } : state
}

/** 위치 알림에 보낼 `current_recommendation_id`. 일시정지·막힘도 재생 중으로 본다 */
export function currentRecommendationId(state: MusicState): string | null {
  return state.status === 'idle' ? null : state.candidate.recommendation_id
}

/** 오디오 훅에 줄 대상 */
export function segmentTarget(state: MusicState): SegmentTarget | null {
  if (state.status === 'idle') return null
  const { audio_url, segment } = state.candidate.track
  return {
    src: audio_url,
    startMs: segment.start_ms,
    endMs: segment.end_ms,
    playing: state.status === 'playing',
  }
}

/** 재생 중인 후보의 주소가 만료됐는지. 일시정지 뒤 다시 재생할 때 본다 (4.7절) */
export function audioExpired(state: MusicState, now: number): boolean {
  if (state.status === 'idle') return false
  const expiresAt = state.candidate.track.audio_url_expires_at
  return expiresAt !== null && Date.parse(expiresAt) <= now
}

/** 미리 받은 위치 알림 응답과, 그 요청의 범위·보낸 ID */
export type Prefetched = {
  chapterNo: number
  range: PageRange
  sentId: string | null
  response: PositionResponse
}

/**
 * 넘긴 화면에 미리 받은 응답을 쓸 수 있는지 (Phase 33 A-1).
 * 같은 챕터·범위이고, 받은 뒤 재생 상태가 바뀌지 않았고(보낸 ID = 지금 보낼 ID), `play`면 주소가 곧 만료되지 않아야 한다.
 */
export function canUsePrefetched(
  prefetched: Prefetched | null,
  at: { chapterNo: number; range: PageRange; currentId: string | null; now: number },
): boolean {
  if (!prefetched) return false
  if (prefetched.chapterNo !== at.chapterNo) return false
  if (prefetched.range.first !== at.range.first || prefetched.range.last !== at.range.last) {
    return false
  }
  if (prefetched.sentId !== at.currentId) return false
  if (prefetched.response.action === 'keep') return true
  return prefetched.response.candidates
    .filter(isPlayable)
    .every(
      ({ track }) =>
        track.audio_url_expires_at === null ||
        Date.parse(track.audio_url_expires_at) > at.now + EXPIRY_MARGIN_MS,
    )
}
