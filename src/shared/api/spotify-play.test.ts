import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEVICE_RETRY_MS, playTrack } from './spotify-play'

const status = (code: number) => new Response(null, { status: code })

function setup(responses: (() => Promise<Response>)[]) {
  const fetchMock = vi.fn<typeof fetch>()
  for (const response of responses) fetchMock.mockImplementationOnce(response)
  vi.stubGlobal('fetch', fetchMock)
  const getToken = vi.fn(() => Promise.resolve<string | null>('old-token'))
  const refreshToken = vi.fn(() => Promise.resolve<string | null>('new-token'))
  const play = (shouldRetry?: () => boolean) =>
    playTrack({
      deviceId: 'device-1',
      trackId: '0aB1cD2eF3gH4iJ5kL6mN7',
      getToken,
      refreshToken,
      shouldRetry,
    })
  return { fetchMock, getToken, refreshToken, play }
}

const headerOf = (init: RequestInit | undefined, name: string) =>
  new Headers(init?.headers).get(name)

afterEach(() => {
  vi.useRealTimers()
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

  describe('404(재생 기기를 아직 모름)', () => {
    it('1초가 지나기 전에는 다시 보내지 않고, 1초 뒤 다시 보내 성공하면 재생', async () => {
      vi.useFakeTimers()
      const { fetchMock, play } = setup([
        () => Promise.resolve(status(404)),
        () => Promise.resolve(status(204)),
      ])

      const result = play()
      await vi.advanceTimersByTimeAsync(DEVICE_RETRY_MS - 1)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)

      await expect(result).resolves.toBe('playing')
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(fetchMock.mock.calls[1]?.[0]).toBe(fetchMock.mock.calls[0]?.[0])
      expect(fetchMock.mock.calls[1]?.[1]?.body).toBe(fetchMock.mock.calls[0]?.[1]?.body)
    })

    it('다시 보내도 404면 기기가 없다(no_device)고 알리고, 세 번째는 보내지 않는다', async () => {
      vi.useFakeTimers()
      const { fetchMock, play } = setup([
        () => Promise.resolve(status(404)),
        () => Promise.resolve(status(404)),
        () => Promise.resolve(status(204)),
      ])

      const result = play()
      await vi.advanceTimersByTimeAsync(DEVICE_RETRY_MS * 3)

      await expect(result).resolves.toBe('no_device')
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('다시 보낸 응답이 404가 아닌 실패면 재생할 수 없다(unavailable)', async () => {
      vi.useFakeTimers()
      const { play } = setup([
        () => Promise.resolve(status(404)),
        () => Promise.resolve(status(500)),
      ])

      const result = play()
      await vi.advanceTimersByTimeAsync(DEVICE_RETRY_MS)

      await expect(result).resolves.toBe('unavailable')
    })

    it('401로 새 토큰을 받은 뒤 404면 새 토큰으로 다시 보낸다', async () => {
      vi.useFakeTimers()
      const { fetchMock, play } = setup([
        () => Promise.resolve(status(401)),
        () => Promise.resolve(status(404)),
        () => Promise.resolve(status(204)),
      ])

      const result = play()
      await vi.advanceTimersByTimeAsync(DEVICE_RETRY_MS)

      await expect(result).resolves.toBe('playing')
      expect(fetchMock).toHaveBeenCalledTimes(3)
      expect(headerOf(fetchMock.mock.calls[2]?.[1], 'Authorization')).toBe('Bearer new-token')
    })

    it('기다린 뒤 shouldRetry가 false면 다시 보내지 않고 재생할 수 없다', async () => {
      vi.useFakeTimers()
      const { fetchMock, play } = setup([
        () => Promise.resolve(status(404)),
        () => Promise.resolve(status(204)),
      ])
      let wanted = true
      const shouldRetry = vi.fn(() => wanted)

      const result = play(shouldRetry)
      await vi.advanceTimersByTimeAsync(0)
      wanted = false
      await vi.advanceTimersByTimeAsync(DEVICE_RETRY_MS)

      await expect(result).resolves.toBe('unavailable')
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(shouldRetry).toHaveBeenCalled()
    })
  })

  it('403·500은 다시 보내지 않는다', async () => {
    vi.useFakeTimers()
    for (const code of [403, 500]) {
      const { fetchMock, play } = setup([
        () => Promise.resolve(status(code)),
        () => Promise.resolve(status(204)),
      ])
      const result = play()
      await vi.advanceTimersByTimeAsync(DEVICE_RETRY_MS * 2)
      await expect(result).resolves.toBe('unavailable')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    }
  })
})
