import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'

import { getSpotifyToken, refreshSpotifyToken, spotifyKeys } from './token'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

const token = (expiresInMinutes = 60) => ({
  access_token: 'BQB-token',
  expires_at: inMinutes(expiresInMinutes),
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getSpotifyToken', () => {
  it('재생용 토큰 주소에 POST 하고, 연결한 사용자면 토큰을 돌려준다', async () => {
    const body = token()
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(json(body)))
    vi.stubGlobal('fetch', fetchMock)

    await expect(getSpotifyToken(new QueryClient())).resolves.toEqual(body)

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(new URL(String(url)).pathname).toBe('/api/spotify/token')
    expect(init?.method).toBe('POST')
  })

  it('연결하지 않은 사용자(404 SPOTIFY_NOT_CONNECTED)면 null이다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() =>
        Promise.resolve(
          json({ code: 'SPOTIFY_NOT_CONNECTED', message: '연결하지 않았습니다.' }, 404),
        ),
      ),
    )

    await expect(getSpotifyToken(new QueryClient())).resolves.toBeNull()
  })

  it('Spotify에 닿지 못하면(502) 오류로 거절한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() =>
        Promise.resolve(json({ code: 'BAD_GATEWAY', message: 'Spotify 오류' }, 502)),
      ),
    )

    await expect(getSpotifyToken(new QueryClient())).rejects.toBeInstanceOf(ApiError)
  })

  it('받아 둔 토큰이 5분 넘게 남았으면 다시 받지 않는다', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(json(token(60))))
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()

    await getSpotifyToken(client)
    await getSpotifyToken(client)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('받아 둔 토큰이 5분 안에 만료되면 다시 받는다', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(token(4)))
      .mockResolvedValueOnce(json(token(60)))
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()

    await getSpotifyToken(client)
    const second = await getSpotifyToken(client)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(new Date(second?.expires_at ?? 0).getTime()).toBeGreaterThan(Date.now() + 30 * 60_000)
  })
})

describe('refreshSpotifyToken', () => {
  it('받아 둔 토큰이 남아 있어도 새로 받는다 (Spotify가 토큰을 거절했을 때)', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(json(token(60))))
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()

    await getSpotifyToken(client)
    await refreshSpotifyToken(client)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(spotifyKeys.token)).toMatchObject({ access_token: 'BQB-token' })
  })
})
