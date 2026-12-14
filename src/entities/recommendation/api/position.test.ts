import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'

import type { PositionRequest, PositionResponse } from '../model/types'
import { notifyPosition } from './position'

function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const request: PositionRequest = {
  chapter_no: 2,
  first_sentence_idx: 412,
  last_sentence_idx: 431,
  current_recommendation_id: null,
}

const play: PositionResponse = {
  action: 'play',
  candidates: [
    {
      recommendation_id: 'c41e7a90-6b2d-4f0a-b1c3-9e8d7f6a5b40',
      selection_reason: 'embedding',
      track: {
        id: 'track_0001100',
        title: 'Quiet Streets',
        artist: 'Example Artist',
        spotify_track_id: null,
        audio_url: 'https://example.r2.cloudflarestorage.com/a.mp3',
        audio_url_expires_at: '2026-12-01T13:00:00Z',
        duration_ms: 184000,
        segment: { start_ms: 42500, end_ms: 96000 },
        license: 'CC-BY-4.0',
        attribution: 'Quiet Streets by Example Artist, CC BY 4.0',
        liked: false,
        disliked: false,
      },
    },
  ],
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('notifyPosition', () => {
  it('책의 위치 알림 주소로 범위와 재생 중인 ID를 POST 한다', async () => {
    const fetchMock = stubFetch({ action: 'keep' })
    await notifyPosition('book-1', { ...request, current_recommendation_id: 'rec-1' })

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(new URL(String(url)).pathname).toBe('/api/books/book-1/position')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({
      chapter_no: 2,
      first_sentence_idx: 412,
      last_sentence_idx: 431,
      current_recommendation_id: 'rec-1',
    })
  })

  it('재생 중인 곡이 없으면 current_recommendation_id를 null로 보낸다', async () => {
    const fetchMock = stubFetch({ action: 'keep' })
    await notifyPosition('book-1', request)

    const init = fetchMock.mock.calls[0]?.[1]
    expect(JSON.parse(String(init?.body))).toHaveProperty('current_recommendation_id', null)
  })

  it('응답을 그대로 돌려준다', async () => {
    stubFetch(play)
    await expect(notifyPosition('book-1', request)).resolves.toEqual(play)
  })

  it('부를 때마다 요청을 보낸다 (같은 값이어도 캐시하지 않는다)', async () => {
    const fetchMock = stubFetch({ action: 'keep' })
    await notifyPosition('book-1', request)
    await notifyPosition('book-1', request)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('실패하면 ApiError로 거절한다', async () => {
    stubFetch({ code: 'NOT_FOUND', message: '없음' }, 404)
    await expect(notifyPosition('book-1', request)).rejects.toBeInstanceOf(ApiError)
  })
})
