import { describe, expect, it } from 'vitest'

import type { Candidate, PositionResponse } from '@/entities/recommendation'

import {
  applyResponse,
  audioExpired,
  blocked,
  canUsePrefetched,
  currentRecommendationId,
  IDLE,
  type MusicState,
  pause,
  type Prefetched,
  resume,
  segmentEnded,
  segmentFailed,
  segmentTarget,
  spotifyTarget,
  withoutSpotify,
} from './scene-music'

const NOW = Date.parse('2026-12-11T12:00:00Z')
const LATER = '2026-12-11T13:00:00Z'

function embedding(id: string, overrides: Partial<Candidate['track']> = {}): Candidate {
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
      ...overrides,
    },
  }
}

function designated(id: string): Candidate {
  return {
    recommendation_id: id,
    selection_reason: 'designated',
    track: {
      id: null,
      title: '지정 곡',
      artist: null,
      spotify_track_id: '0aB1cD2eF3gH4iJ5kL6mN7',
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
const KEEP: PositionResponse = { action: 'keep' }
/** 무작위 대역: 늘 첫 후보 */
const first = () => 0
/** 무작위 대역: 늘 마지막 후보 */
const last = () => 0.999

const playingId = (state: MusicState) => currentRecommendationId(state)

describe('applyResponse', () => {
  it('play면 designated를 건너뛰고 embedding 가운데 무작위 하나를 재생한다', () => {
    const response = play(designated('d1'), embedding('e1'), embedding('e2'))
    expect(playingId(applyResponse(IDLE, response, first))).toBe('e1')
    expect(playingId(applyResponse(IDLE, response, last))).toBe('e2')
    expect(applyResponse(IDLE, response, first).status).toBe('playing')
  })

  it('재생 중이어도 play면 새 후보로 바꾼다', () => {
    const playing = applyResponse(IDLE, play(embedding('e1')), first)
    expect(playingId(applyResponse(playing, play(embedding('e9')), first))).toBe('e9')
  })

  it('틀 수 있는 후보가 없으면 idle (빈 목록, designated뿐, 주소나 구간이 없는 embedding)', () => {
    const playing = applyResponse(IDLE, play(embedding('e1')), first)
    expect(applyResponse(playing, play(), first)).toEqual(IDLE)
    expect(applyResponse(playing, play(designated('d1')), first)).toEqual(IDLE)
    expect(
      applyResponse(
        playing,
        play(embedding('e2', { audio_url: null }), embedding('e3', { segment: null })),
        first,
      ),
    ).toEqual(IDLE)
  })

  it('keep이면 그대로 둔다 (재생 중이면 계속, 곡이 없으면 없음)', () => {
    const playing = applyResponse(IDLE, play(embedding('e1')), first)
    const paused = pause(playing)
    expect(applyResponse(playing, KEEP, first)).toBe(playing)
    expect(applyResponse(paused, KEEP, first)).toBe(paused)
    expect(applyResponse(IDLE, KEEP, first)).toBe(IDLE)
  })
})

describe('구간 끝과 실패', () => {
  const response = play(embedding('e1'), embedding('e2'), embedding('e3'))

  it('구간이 끝나면 idle', () => {
    expect(segmentEnded(applyResponse(IDLE, response, first))).toEqual(IDLE)
  })

  it('음원을 못 불러오면 아직 틀지 않은 다른 embedding, 모두 실패하면 idle', () => {
    let state = applyResponse(IDLE, response, first) // e1
    state = segmentFailed(state, first) // e2 또는 e3
    const second = playingId(state)
    expect(['e2', 'e3']).toContain(second)

    state = segmentFailed(state, first)
    const third = playingId(state)
    expect(['e2', 'e3']).toContain(third)
    expect(third).not.toBe(second)

    expect(segmentFailed(state, first)).toEqual(IDLE)
  })

  it('idle에서 끝·실패가 와도 idle', () => {
    expect(segmentEnded(IDLE)).toEqual(IDLE)
    expect(segmentFailed(IDLE, first)).toEqual(IDLE)
  })
})

describe('일시정지와 자동 재생 막힘', () => {
  const playing = applyResponse(IDLE, play(embedding('e1')), first)

  it('일시정지·막힘이어도 같은 후보를 재생 중으로 보고 그 ID를 보낸다', () => {
    expect(pause(playing)).toMatchObject({ status: 'paused' })
    expect(blocked(playing)).toMatchObject({ status: 'blocked' })
    expect(currentRecommendationId(pause(playing))).toBe('e1')
    expect(currentRecommendationId(blocked(playing))).toBe('e1')
  })

  it('다시 재생하면 playing', () => {
    expect(resume(pause(playing))).toMatchObject({ status: 'playing' })
    expect(resume(blocked(playing))).toMatchObject({ status: 'playing' })
  })

  it('곡이 없으면 일시정지·재생·막힘이 아무것도 바꾸지 않는다', () => {
    expect(pause(IDLE)).toEqual(IDLE)
    expect(resume(IDLE)).toEqual(IDLE)
    expect(blocked(IDLE)).toEqual(IDLE)
  })
})

describe('currentRecommendationId', () => {
  it('곡이 없으면 null', () => {
    expect(currentRecommendationId(IDLE)).toBeNull()
  })
})

describe('segmentTarget', () => {
  const playing = applyResponse(IDLE, play(embedding('e1')), first)

  it('재생 중이면 그 후보의 주소와 구간, playing', () => {
    expect(segmentTarget(playing)).toEqual({
      src: 'https://example.com/e1.mp3',
      startMs: 10000,
      endMs: 40000,
      playing: true,
    })
  })

  it('일시정지·막힘이면 같은 구간에 playing false, 곡이 없으면 null', () => {
    expect(segmentTarget(pause(playing))).toMatchObject({ playing: false })
    expect(segmentTarget(blocked(playing))).toMatchObject({ playing: false })
    expect(segmentTarget(IDLE)).toBeNull()
  })
})

describe('audioExpired', () => {
  it('재생 중인 후보의 주소가 만료 시각을 지났으면 true', () => {
    const state = applyResponse(IDLE, play(embedding('e1')), first)
    expect(audioExpired(state, NOW)).toBe(false)
    expect(audioExpired(state, Date.parse(LATER))).toBe(true)
    expect(audioExpired(IDLE, NOW)).toBe(false)
  })
})

describe('canUsePrefetched', () => {
  const prefetched = (overrides: Partial<Prefetched> = {}): Prefetched => ({
    chapterNo: 1,
    range: { first: 10, last: 20 },
    sentId: 'e1',
    response: play(embedding('e2')),
    ...overrides,
  })
  const at = { chapterNo: 1, range: { first: 10, last: 20 }, currentId: 'e1', now: NOW }

  it('같은 챕터·범위이고 보낸 ID가 지금 보낼 ID와 같으면 쓴다', () => {
    expect(canUsePrefetched(prefetched(), at)).toBe(true)
  })

  it('챕터나 범위가 다르면 못 쓴다', () => {
    expect(canUsePrefetched(prefetched(), { ...at, chapterNo: 2 })).toBe(false)
    expect(canUsePrefetched(prefetched(), { ...at, range: { first: 10, last: 21 } })).toBe(false)
  })

  it('받은 뒤 재생 상태가 바뀌었으면(보낸 ID가 다르면) 못 쓴다', () => {
    expect(canUsePrefetched(prefetched(), { ...at, currentId: null })).toBe(false)
    expect(canUsePrefetched(prefetched({ sentId: null }), at)).toBe(false)
  })

  it('play의 틀 수 있는 후보 주소가 5분 안에 만료되면 못 쓴다', () => {
    const soon = new Date(NOW + 4 * 60_000).toISOString()
    const fine = new Date(NOW + 6 * 60_000).toISOString()
    expect(
      canUsePrefetched(
        prefetched({ response: play(embedding('e2', { audio_url_expires_at: soon })) }),
        at,
      ),
    ).toBe(false)
    expect(
      canUsePrefetched(
        prefetched({ response: play(embedding('e2', { audio_url_expires_at: fine })) }),
        at,
      ),
    ).toBe(true)
  })

  it('keep은 주소를 보지 않는다', () => {
    expect(canUsePrefetched(prefetched({ response: KEEP }), at)).toBe(true)
  })

  it('미리 받은 것이 없으면 못 쓴다', () => {
    expect(canUsePrefetched(null, at)).toBe(false)
  })
})

/** Spotify 곡 ID가 정해진 지정 곡 후보 */
function song(id: string, spotifyTrackId: string | null = `sp-${id}`): Candidate {
  const base = designated(id)
  return {
    ...base,
    track: { ...base.track, title: `지정 곡 ${id}`, spotify_track_id: spotifyTrackId },
  }
}

/** Spotify를 쓸 수 있을 때 응답을 적용한다 */
const withSpotify = (state: MusicState, response: PositionResponse, random = first) =>
  applyResponse(state, response, random, true)

const idOf = (state: MusicState) => currentRecommendationId(state)

describe('지정 곡 (Spotify를 쓸 수 있을 때, 4.7절 규칙 1·2)', () => {
  it('designated를 목록 순서대로 먼저 재생한다. embedding은 뒤로 미룬다', () => {
    const state = withSpotify(IDLE, play(embedding('e1'), song('d1'), song('d2')), last)

    expect(state.status).toBe('playing')
    expect(idOf(state)).toBe('d1')
  })

  it('Spotify 곡 ID가 없는 designated는 건너뛴다', () => {
    expect(idOf(withSpotify(IDLE, play(song('d1', null), song('d2'))))).toBe('d2')
  })

  it('Spotify를 쓸 수 없으면(기본) designated를 건너뛴다', () => {
    expect(idOf(applyResponse(IDLE, play(song('d1'), embedding('e1')), first))).toBe('e1')
  })

  it('지정 곡을 재생할 수 없으면 다음 designated, 모두 안 되면 embedding, 그것도 없으면 idle', () => {
    let state = withSpotify(IDLE, play(song('d1'), song('d2'), embedding('e1')))
    state = segmentFailed(state, first)
    expect(idOf(state)).toBe('d2')
    state = segmentFailed(state, first)
    expect(idOf(state)).toBe('e1')
    state = segmentFailed(state, first)
    expect(state).toEqual(IDLE)
  })

  it('Spotify를 더 쓸 수 없게 되면 지정 곡을 버리고 embedding으로 넘어간다', () => {
    const state = withoutSpotify(
      withSpotify(IDLE, play(song('d1'), song('d2'), embedding('e1'))),
      first,
    )

    expect(idOf(state)).toBe('e1')
    expect(state.status).toBe('playing')
    expect(segmentFailed(state, first)).toEqual(IDLE)
  })

  it('embedding을 재생 중이면 Spotify를 쓸 수 없게 돼도 곡은 그대로다', () => {
    const state = applyResponse(IDLE, play(embedding('e1')), first)

    expect(withoutSpotify(state, first)).toEqual(state)
    expect(withoutSpotify(IDLE, first)).toEqual(IDLE)
  })
})

describe('끝난 지정 곡 (D-73)', () => {
  const ended = segmentEnded(withSpotify(IDLE, play(song('d1'), embedding('e1'))))

  it('지정 곡이 끝나면 finished가 되고, 다음 play까지 그 ID를 계속 보낸다', () => {
    expect(ended.status).toBe('finished')
    expect(idOf(ended)).toBe('d1')
    expect(spotifyTarget(ended)).toBeNull()
    expect(segmentTarget(ended)).toBeNull()
  })

  it('embedding 구간이 끝나면 지금처럼 idle이다', () => {
    expect(segmentEnded(applyResponse(IDLE, play(embedding('e1')), first))).toEqual(IDLE)
  })

  it('finished에서는 일시정지·재생·막힘이 아무것도 바꾸지 않고, keep이면 그대로다', () => {
    expect(pause(ended)).toEqual(ended)
    expect(resume(ended)).toEqual(ended)
    expect(blocked(ended)).toEqual(ended)
    expect(withSpotify(ended, KEEP)).toEqual(ended)
  })

  it('finished에서 play를 받으면 새 후보를 재생한다 (같은 곡이어도 처음부터)', () => {
    const next = withSpotify(ended, play(song('d9', 'sp-d1')))

    expect(next.status).toBe('playing')
    expect(idOf(next)).toBe('d9')
  })
})

describe('같은 지정 곡 이어 재생 (D-73)', () => {
  const playing = withSpotify(IDLE, play(song('d1', 'sp-same'), embedding('e1')))

  it('지정 곡이 재생 중일 때 play로 고른 후보가 같은 곡이면 상태는 그대로 두고 후보만 바꾼다', () => {
    const next = withSpotify(playing, play(song('d2', 'sp-same'), embedding('e2')))

    expect(next.status).toBe('playing')
    expect(idOf(next)).toBe('d2')
    expect(spotifyTarget(next)).toEqual(spotifyTarget(playing))
  })

  it('일시정지 중이어도 같은 곡이면 일시정지 그대로 후보만 바꾼다', () => {
    const next = withSpotify(pause(playing), play(song('d2', 'sp-same')))

    expect(next.status).toBe('paused')
    expect(idOf(next)).toBe('d2')
  })

  it('다른 곡이면 새로 재생한다', () => {
    const next = withSpotify(playing, play(song('d2', 'sp-other')))

    expect(spotifyTarget(next)).toEqual({ trackId: 'sp-other', playing: true })
  })
})

describe('spotifyTarget', () => {
  it('지정 곡이면 그 Spotify 곡과 재생 여부, 우리 음원 대상은 null', () => {
    const state = withSpotify(IDLE, play(song('d1')))

    expect(spotifyTarget(state)).toEqual({ trackId: 'sp-d1', playing: true })
    expect(spotifyTarget(pause(state))).toEqual({ trackId: 'sp-d1', playing: false })
    expect(spotifyTarget(blocked(state))).toEqual({ trackId: 'sp-d1', playing: false })
    expect(segmentTarget(state)).toBeNull()
  })

  it('우리 음원이거나 곡이 없으면 null', () => {
    expect(spotifyTarget(applyResponse(IDLE, play(embedding('e1')), first))).toBeNull()
    expect(spotifyTarget(IDLE)).toBeNull()
  })

  it('미리 받은 응답을 쓸지 볼 때 지정 곡은 주소 만료를 보지 않는다', () => {
    const prefetched: Prefetched = {
      chapterNo: 1,
      range: { first: 0, last: 9 },
      sentId: null,
      response: play(song('d1'), embedding('e1')),
    }

    expect(
      canUsePrefetched(prefetched, {
        chapterNo: 1,
        range: { first: 0, last: 9 },
        currentId: null,
        now: NOW,
      }),
    ).toBe(true)
  })
})
