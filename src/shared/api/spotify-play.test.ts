import { afterEach, describe, expect, it, vi } from 'vitest'

import { playTrack } from './spotify-play'

const status = (code: number) => new Response(null, { status: code })

function setup(responses: (() => Promise<Response>)[]) {
  const fetchMock = vi.fn<typeof fetch>()
  for (const response of responses) fetchMock.mockImplementationOnce(response)
  vi.stubGlobal('fetch', fetchMock)
  const getToken = vi.fn(() => Promise.resolve<string | null>('old-token'))
  const refreshToken = vi.fn(() => Promise.resolve<string | null>('new-token'))
  const play = () =>
    playTrack({ deviceId: 'device-1', trackId: '0aB1cD2eF3gH4iJ5kL6mN7', getToken, refreshToken })
  return { fetchMock, getToken, refreshToken, play }
}

const headerOf = (init: RequestInit | undefined, name: string) =>
  new Headers(init?.headers).get(name)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('playTrack', () => {
  it('그 기기에서 곡을 처음부터 재생하라고 Spotify에 PUT 한다', async () => {
    const { fetchMock, play } = setup([() => Promise.resolve(status(204))])

    await expect(play()).resolves.toBe('playing')

    const [url, init] = fetchMock.mock.calls[0] ?? []
    const target = new URL(String(url))
    expect(target.origin + target.pathname).toBe('https://api.spotify.com/v1/me/player/play')
    expect(target.searchParams.get('device_id')).toBe('device-1')
    expect(init?.method).toBe('PUT')
    expect(headerOf(init, 'Authorization')).toBe('Bearer old-token')
    expect(JSON.parse(String(init?.body))).toEqual({
      uris: ['spotify:track:0aB1cD2eF3gH4iJ5kL6mN7'],
      position_ms: 0,
    })
  })

  it('403이면 이 계정으로 재생할 수 없다', async () => {
    const { play } = setup([() => Promise.resolve(status(403))])

    await expect(play()).resolves.toBe('unavailable')
  })

  it('401이면 토큰을 새로 받아 한 번 더 보낸다', async () => {
    const { fetchMock, refreshToken, play } = setup([
      () => Promise.resolve(status(401)),
      () => Promise.resolve(status(204)),
    ])

    await expect(play()).resolves.toBe('playing')

    expect(refreshToken).toHaveBeenCalledTimes(1)
    expect(headerOf(fetchMock.mock.calls[1]?.[1], 'Authorization')).toBe('Bearer new-token')
  })

  it('다시 보내도 401이면 재생할 수 없다', async () => {
    const { play } = setup([() => Promise.resolve(status(401)), () => Promise.resolve(status(401))])

    await expect(play()).resolves.toBe('unavailable')
  })

  it('토큰이 없거나(연결이 끊김) 네트워크가 실패하면 재생할 수 없다', async () => {
    const noToken = setup([])
    noToken.getToken.mockResolvedValueOnce(null)
    await expect(noToken.play()).resolves.toBe('unavailable')
    expect(noToken.fetchMock).not.toHaveBeenCalled()

    const offline = setup([() => Promise.reject(new TypeError('Failed to fetch'))])
    await expect(offline.play()).resolves.toBe('unavailable')
  })
})
