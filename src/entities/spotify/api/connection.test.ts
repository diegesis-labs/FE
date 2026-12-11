import { MutationObserver, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { connectSpotify, disconnectSpotifyMutation } from './connection'
import { spotifyKeys } from './token'

const AUTHORIZATION_URL =
  'https://accounts.spotify.com/authorize?client_id=abc&response_type=code&state=xyz&show_dialog=true'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('connectSpotify', () => {
  it('연결 시작 주소에 POST 하고, 받은 동의 화면 주소로 고치지 않고 이동한다', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ authorization_url: AUTHORIZATION_URL }), {
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const navigate = vi.fn<(url: string) => void>()

    await connectSpotify(navigate)

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(new URL(String(url)).pathname).toBe('/api/spotify/connect')
    expect(init?.method).toBe('POST')
    expect(navigate).toHaveBeenCalledWith(AUTHORIZATION_URL)
  })
})

describe('disconnectSpotifyMutation', () => {
  it('연결 주소에 DELETE 하고, 받아 둔 토큰을 버려 연결하지 않은 상태(null)로 둔다', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    )
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()
    client.setQueryData(spotifyKeys.token, {
      access_token: 'BQB-token',
      expires_at: '2099-01-01T00:00:00Z',
    })

    await new MutationObserver(client, disconnectSpotifyMutation()).mutate()

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(new URL(String(url)).pathname).toBe('/api/spotify/connection')
    expect(init?.method).toBe('DELETE')
    expect(client.getQueryData(spotifyKeys.token)).toBeNull()
  })
})
