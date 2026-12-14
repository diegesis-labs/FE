import { describe, expect, it } from 'vitest'

import type { Candidate, PositionResponse } from '@/entities/recommendation'

import {
  afterDislike,
  dislikeKey,
  isDisliked,
  isLiked,
  likeKey,
  NO_MARKS,
  withDislike,
  withLike,
} from './reactions'
import { applyResponse, currentRecommendationId, IDLE, type MusicState } from './scene-music'

const LATER = '2099-01-01T00:00:00Z'

function embedding(id: string, track: Partial<Candidate['track']> = {}): Candidate {
  return {
    recommendation_id: id,
    selection_reason: 'embedding',
    track: {
      id: `track-${id}`,
      title: `곡 ${id}`,
      artist: '아티스트',
      spotify_track_id: null,
      audio_url: `https://example.com/${id}.mp3`,
      audio_url_expires_at: LATER,
      duration_ms: 180000,
      segment: { start_ms: 10000, end_ms: 40000 },
      license: 'CC-BY-4.0',
      attribution: `곡 ${id} by 아티스트, CC BY 4.0`,
      liked: false,
      disliked: false,
      ...track,
    },
  }
}

function designated(id: string, spotifyTrackId = `sp-${id}`): Candidate {
  return {
    recommendation_id: id,
    selection_reason: 'designated',
    track: {
      id: null,
      title: `지정 곡 ${id}`,
      artist: null,
      spotify_track_id: spotifyTrackId,
      audio_url: null,
      audio_url_expires_at: null,
      duration_ms: null,
      segment: null,
      license: null,
      attribution: null,
      liked: false,
      disliked: false,
    },
  }
}

const play = (...candidates: Candidate[]): PositionResponse => ({ action: 'play', candidates })
const first = () => 0
const last = () => 0.999
const playingId = (state: MusicState) => currentRecommendationId(state)

describe('likeKey, dislikeKey', () => {
  it('좋아요는 곡 단위다: 우리 곡은 track.id, 지정 곡은 Spotify 곡 ID', () => {
    expect(likeKey(embedding('e1'))).toBe('track:track-e1')
    expect(likeKey(embedding('e2', { id: 'track-e1' }))).toBe('track:track-e1')
    expect(likeKey(designated('d1', 'abc'))).toBe('spotify:abc')
  })

  it('싫어요는 우리 곡은 구간(곡과 구간 위치), 지정 곡은 Spotify 곡 단위다', () => {
    expect(dislikeKey(embedding('e1'))).toBe('segment:track-e1:10000:40000')
    // 같은 곡의 다른 구간은 다른 대상이다.
    expect(dislikeKey(embedding('e1', { segment: { start_ms: 40000, end_ms: 70000 } }))).toBe(
      'segment:track-e1:40000:70000',
    )
    expect(dislikeKey(designated('d1', 'abc'))).toBe('spotify:abc')
  })
})

describe('isLiked, isDisliked와 사용자 표시 (재생 규칙 8번)', () => {
  it('응답에 값이 없으면(BE가 필드를 내기 전) 누르지 않은 상태로 본다', () => {
    const track: Partial<Candidate['track']> = { ...embedding('e1').track }
    delete track.liked
    delete track.disliked
    const old = { ...embedding('e1'), track } as Candidate

    expect(isLiked(old, NO_MARKS)).toBe(false)
    expect(isDisliked(old, NO_MARKS)).toBe(false)
  })

  it('누른 적이 없으면 응답의 값을 그대로 쓴다', () => {
    expect(isLiked(embedding('e1', { liked: true }), NO_MARKS)).toBe(true)
    expect(isDisliked(designated('d1'), NO_MARKS)).toBe(false)
  })

  it('좋아요를 누르면 같은 곡인 다른 후보(다른 구간, 다른 응답)도 좋아요로 보인다', () => {
    const marks = withLike(NO_MARKS, embedding('e1'), true)

    expect(isLiked(embedding('e1'), marks)).toBe(true)
    expect(
      isLiked(embedding('e9', { id: 'track-e1', segment: { start_ms: 0, end_ms: 5000 } }), marks),
    ).toBe(true)
    expect(isLiked(embedding('e2'), marks)).toBe(false)
  })

  it('취소하면 응답이 좋아요였어도 좋아요가 아니게 보인다 (누르기 전에 받은 응답)', () => {
    const marks = withLike(NO_MARKS, designated('d1', 'abc'), false)

    expect(
      isLiked(
        { ...designated('d2', 'abc'), track: { ...designated('d2', 'abc').track, liked: true } },
        marks,
      ),
    ).toBe(false)
  })

  it('싫어요는 같은 구간에만 보이고, 같은 곡의 다른 구간에는 보이지 않는다', () => {
    const marks = withDislike(NO_MARKS, embedding('e1'), true)

    expect(isDisliked(embedding('e7', { id: 'track-e1' }), marks)).toBe(true)
    expect(
      isDisliked(
        embedding('e8', { id: 'track-e1', segment: { start_ms: 40000, end_ms: 70000 } }),
        marks,
      ),
    ).toBe(false)
  })

  it('좋아요와 싫어요는 서로 영향을 주지 않는다', () => {
    const marks = withDislike(withLike(NO_MARKS, embedding('e1'), true), embedding('e1'), true)

    expect(isLiked(embedding('e1'), marks)).toBe(true)
    expect(isDisliked(embedding('e1'), marks)).toBe(true)
    expect(isLiked(embedding('e1'), withDislike(marks, embedding('e1'), false))).toBe(true)
  })

  it('누른 상태를 바꿔도 앞의 표시는 그대로다 (새 값을 돌려준다)', () => {
    const marks = withLike(NO_MARKS, embedding('e1'), true)
    withLike(marks, embedding('e1'), false)

    expect(isLiked(embedding('e1'), marks)).toBe(true)
    expect(isLiked(embedding('e1'), NO_MARKS)).toBe(false)
  })
})

describe('afterDislike (재생 규칙 5·6번)', () => {
  it('지정 곡에 싫어요를 누르면 다음 지정 곡을 재생한다', () => {
    const state = applyResponse(
      IDLE,
      play(designated('d1'), designated('d2'), embedding('e1')),
      first,
      true,
    )
    expect(playingId(state)).toBe('d1')

    const next = afterDislike(state, first)
    expect(playingId(next)).toBe('d2')
    expect(next.status).toBe('playing')
  })

  it('남은 지정 곡이 없으면 embedding 가운데 무작위 하나를 재생한다', () => {
    const state = applyResponse(
      IDLE,
      play(designated('d1'), embedding('e1'), embedding('e2')),
      first,
      true,
    )

    expect(playingId(afterDislike(state, first))).toBe('e1')
    expect(playingId(afterDislike(state, last))).toBe('e2')
  })

  it('embedding에 싫어요를 누르면 아직 틀지 않은 embedding 가운데 하나를 재생한다', () => {
    const state = applyResponse(
      IDLE,
      play(embedding('e1'), embedding('e2'), embedding('e3')),
      first,
    )
    expect(playingId(state)).toBe('e1')

    const next = afterDislike(state, first)
    expect(playingId(next)).toBe('e2')
    expect(playingId(afterDislike(next, first))).toBe('e3')
  })

  it('후보를 모두 싫어요로 넘기면 곡 없음이 된다', () => {
    const state = applyResponse(IDLE, play(embedding('e1')), first)

    expect(afterDislike(state, first)).toEqual(IDLE)
  })

  it('일시정지 중에 싫어요를 눌러도 다음 후보는 재생한다 (음악을 멈추지 않는다)', () => {
    const state = applyResponse(IDLE, play(embedding('e1'), embedding('e2')), first)
    const paused: MusicState = state.status === 'idle' ? state : { ...state, status: 'paused' }

    const next = afterDislike(paused, first)
    expect(playingId(next)).toBe('e2')
    expect(next.status).toBe('playing')
  })

  it('싫어요한 적 있는 후보(disliked: true)도 다른 후보처럼 고른다 (D-75)', () => {
    const state = applyResponse(
      IDLE,
      play(embedding('e1'), embedding('e2', { disliked: true })),
      first,
    )

    expect(playingId(afterDislike(state, first))).toBe('e2')
  })
})
