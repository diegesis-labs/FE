import { afterEach, describe, expect, it, vi } from 'vitest'

import { sendPlaybackEvent } from './events'

function stubFetch(status = 204) {
  const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status })))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('sendPlaybackEvent', () => {
  it('선곡 ID의 반응 경로로 종류와 위치를 POST 한다', async () => {
    const fetchMock = stubFetch()

    await sendPlaybackEvent('c41e7a90-6b2d-4f0a-b1c3-9e8d7f6a5b40', {
      type: 'disliked',
      position_ms: 58200,
    })

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(String(url)).toMatch(
      /\/api\/recommendations\/c41e7a90-6b2d-4f0a-b1c3-9e8d7f6a5b40\/events$/,
    )
    expect(init?.method).toBe('POST')
    expect(JSON.parse(String(init?.body))).toEqual({ type: 'disliked', position_ms: 58200 })
  })

  it('위치는 0 이상의 정수로 보낸다', async () => {
    const fetchMock = stubFetch()

    await sendPlaybackEvent('id-1', { type: 'started', position_ms: 42500.7 })
    await sendPlaybackEvent('id-1', { type: 'started', position_ms: -3 })

    const bodies = fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
    expect(bodies.map((b: { position_ms: number }) => b.position_ms)).toEqual([42500, 0])
  })

  it('실패해도 던지지 않는다 (재생과 화면에 영향을 주지 않는다)', async () => {
    stubFetch(404)
    await expect(
      sendPlaybackEvent('id-1', { type: 'liked', position_ms: 0 }),
    ).resolves.toBeUndefined()

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.reject(new TypeError('offline'))),
    )
    await expect(
      sendPlaybackEvent('id-1', { type: 'liked', position_ms: 0 }),
    ).resolves.toBeUndefined()
  })
})
