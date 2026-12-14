import type { Candidate } from '@/entities/recommendation'

import { type MusicState, segmentFailed } from './scene-music'

/**
 * 좋아요·싫어요의 대상과 표시 (Phase 38, BE docs/API.md 4.7절 재생 규칙 5·6·8번, 4.8절, D-74, D-75).
 * - 좋아요는 곡 단위다. 우리 곡은 `track.id`, 지정 곡은 Spotify 곡 ID.
 * - 싫어요는 우리 곡은 구간 단위, 지정 곡은 Spotify 곡 단위다. 응답에 구간 ID가 없어 곡과 구간 위치로 가린다.
 * - 후보의 `liked`·`disliked`는 응답을 만든 순간의 값이다. 누른 뒤에는 사용자가 마지막으로 누른 상태(`Marks`)를
 *   같은 대상의 모든 후보에 입혀 보인다. 누르기 전에 미리 받아 둔 응답도 같다.
 */

/** 사용자가 이 리더에서 누른 상태. 대상 키 → 상태 */
export type Marks = {
  liked: Readonly<Record<string, boolean>>
  disliked: Readonly<Record<string, boolean>>
}

export const NO_MARKS: Marks = { liked: {}, disliked: {} }

type Random = () => number

/** 좋아요의 대상: 같은 곡이면 같은 키 */
export function likeKey({ selection_reason, track }: Candidate): string {
  return selection_reason === 'designated'
    ? `spotify:${track.spotify_track_id}`
    : `track:${track.id}`
}

/** 싫어요의 대상: 우리 곡은 같은 구간, 지정 곡은 같은 Spotify 곡이면 같은 키 */
export function dislikeKey({ selection_reason, track }: Candidate): string {
  return selection_reason === 'designated'
    ? `spotify:${track.spotify_track_id}`
    : `segment:${track.id}:${track.segment?.start_ms}:${track.segment?.end_ms}`
}

// 응답에 값이 없으면(BE가 Epic 7을 내기 전) 누르지 않은 상태로 본다.
export function isLiked(candidate: Candidate, marks: Marks): boolean {
  return marks.liked[likeKey(candidate)] ?? candidate.track.liked === true
}

export function isDisliked(candidate: Candidate, marks: Marks): boolean {
  return marks.disliked[dislikeKey(candidate)] ?? candidate.track.disliked === true
}

export function withLike(marks: Marks, candidate: Candidate, value: boolean): Marks {
  return { ...marks, liked: { ...marks.liked, [likeKey(candidate)]: value } }
}

export function withDislike(marks: Marks, candidate: Candidate, value: boolean): Marks {
  return { ...marks, disliked: { ...marks.disliked, [dislikeKey(candidate)]: value } }
}

/**
 * 재생 중인 후보에 싫어요를 눌렀다. 음악을 멈추지 않고 재생할 수 없을 때와 같이 다음 후보로 넘어간다(규칙 5번).
 * 지정 곡이면 다음 지정 곡, 없으면 `embedding` 무작위, `embedding`이면 아직 틀지 않은 `embedding` 가운데 하나다.
 * 남은 후보가 없으면 곡 없음이다(규칙 6번). 싫어요한 적 있는 후보도 고른다(D-75).
 */
export function afterDislike(state: MusicState, random: Random): MusicState {
  return segmentFailed(state, random)
}
