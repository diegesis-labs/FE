import type { Candidate, CandidateSegment, PositionResponse } from '@/entities/recommendation'
import type { SegmentTarget } from '@/shared/lib/audio'
import type { SpotifyTarget } from '@/shared/lib/spotify'

import type { PageRange } from './paginate'

/**
 * 리더 음악의 재생 상태와 규칙 (Phase 33·34, BE docs/API.md 4.7절 "프론트엔드의 재생 규칙").
 * - Spotify를 쓸 수 있으면 `designated`를 목록 순서대로 먼저, 못 틀면 다음 `designated`, 그다음 `embedding` 가운데 무작위 하나(규칙 1).
 * - Spotify를 쓸 수 없으면(연결 안 함, Premium 아님, SDK 미지원) `designated`를 건너뛴다(규칙 2, D-72).
 * - 끝난 지정 곡은 다음 `play`까지 ID를 계속 보내고(`finished`), 재생 중인 지정 곡과 같은 곡이 다시 고르게 되면 이어 재생한다(D-73).
 */

/** 우리 음원으로 틀 수 있는 후보: `embedding`이고 주소와 구간이 있다 */
export type SegmentCandidate = Candidate & {
  selection_reason: 'embedding'
  track: Candidate['track'] & { audio_url: string; segment: CandidateSegment }
}

/** Spotify로 틀 수 있는 후보: `designated`이고 Spotify 곡 ID가 있다 */
export type SpotifyCandidate = Candidate & {
  selection_reason: 'designated'
  track: Candidate['track'] & { spotify_track_id: string }
}

export type PlayableCandidate = SegmentCandidate | SpotifyCandidate

export type MusicState =
  | { status: 'idle' }
  | {
      /**
       * playing: 재생 중, paused: 사용자가 멈춤, blocked: 브라우저가 자동 재생을 막아 "음악 켜기"를 기다림,
       * finished: 지정 곡을 끝까지 재생함. 소리는 없지만 다음 `play`까지 그 ID를 보낸다(D-73)
       */
      status: 'playing' | 'paused' | 'blocked' | 'finished'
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

function isSegment(candidate: Candidate): candidate is SegmentCandidate {
  return (
    candidate.selection_reason === 'embedding' &&
    candidate.track.audio_url !== null &&
    candidate.track.segment !== null
  )
}

function isSpotify(candidate: Candidate): candidate is SpotifyCandidate {
  return candidate.selection_reason === 'designated' && candidate.track.spotify_track_id !== null
}

/** 아직 틀지 않은 후보 가운데 다음 것: `designated`는 목록 순서대로 먼저, 없으면 `embedding` 가운데 무작위 하나 */
function pick(candidates: PlayableCandidate[], tried: string[], random: Random) {
  const rest = candidates.filter((c) => !tried.includes(c.recommendation_id))
  const song = rest.find(isSpotify)
  if (song) return song
  const segments = rest.filter(isSegment)
  if (segments.length === 0) return undefined
  return segments[Math.min(Math.floor(random() * segments.length), segments.length - 1)]
}

const trackIdOf = (candidate: PlayableCandidate) =>
  isSpotify(candidate) ? candidate.track.spotify_track_id : null

/**
 * 위치 알림 응답을 적용한다. `keep`은 그대로, `play`는 위 규칙대로 하나를 고른다.
 * `spotify`가 false(기본)면 `designated`를 후보에서 뺀다.
 */
export function applyResponse(
  state: MusicState,
  response: PositionResponse,
  random: Random,
  spotify = false,
): MusicState {
  if (response.action === 'keep') return state
  const candidates = response.candidates.filter(
    (c): c is PlayableCandidate => isSegment(c) || (spotify && isSpotify(c)),
  )
  const candidate = pick(candidates, [], random)
  if (!candidate) return IDLE
  const next = { candidates, candidate, tried: [candidate.recommendation_id] }
  // D-73: 재생 중(일시정지·막힘 포함)인 지정 곡과 같은 곡이면 소리를 끊지 않고 후보만 바꾼다.
  const sameSong =
    (state.status === 'playing' || state.status === 'paused' || state.status === 'blocked') &&
    trackIdOf(candidate) !== null &&
    trackIdOf(candidate) === trackIdOf(state.candidate)
  return { ...next, status: sameSong ? state.status : 'playing' }
}

/** 곡이 끝났다. 다음 후보를 잇지 않는다 (규칙 2·3). 지정 곡은 `finished`로 ID를 남긴다(D-73) */
export function segmentEnded(state: MusicState): MusicState {
  if (state.status === 'idle') return state
  return isSpotify(state.candidate) ? { ...state, status: 'finished' } : IDLE
}

/** 지금 후보를 재생할 수 없다. 아직 틀지 않은 다음 후보로 넘어가고, 없으면 곡 없음 */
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

/**
 * 이 리더에서 Spotify를 더 쓸 수 없게 됐다 (Premium 아님, SDK 오류 등).
 * 지정 곡을 후보에서 빼고, 지정 곡을 재생 중이었으면 `embedding`으로 넘어간다.
 */
export function withoutSpotify(state: MusicState, random: Random): MusicState {
  if (state.status === 'idle') return state
  const candidates = state.candidates.filter(isSegment)
  if (!isSpotify(state.candidate)) return { ...state, candidates }
  return segmentFailed({ ...state, candidates }, random)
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

/** 우리 음원 훅에 줄 대상. 지정 곡이면 null */
export function segmentTarget(state: MusicState): SegmentTarget | null {
  if (state.status === 'idle' || state.status === 'finished') return null
  if (!isSegment(state.candidate)) return null
  const { audio_url, segment } = state.candidate.track
  return {
    src: audio_url,
    startMs: segment.start_ms,
    endMs: segment.end_ms,
    playing: state.status === 'playing',
  }
}

/** Spotify 재생기에 줄 대상. 우리 음원이거나 끝난 지정 곡이면 null */
export function spotifyTarget(state: MusicState): SpotifyTarget | null {
  if (state.status === 'idle' || state.status === 'finished') return null
  if (!isSpotify(state.candidate)) return null
  return { trackId: state.candidate.track.spotify_track_id, playing: state.status === 'playing' }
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
    .filter(isSegment)
    .every(
      ({ track }) =>
        track.audio_url_expires_at === null ||
        Date.parse(track.audio_url_expires_at) > at.now + EXPIRY_MARGIN_MS,
    )
}
