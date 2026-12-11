const PLAY_URL = 'https://api.spotify.com/v1/me/player/play'

export type PlayResult = 'playing' | 'unavailable'

type PlayTrackOptions = {
  deviceId: string
  trackId: string
  getToken: () => Promise<string | null>
  /** Spotify가 토큰을 거절했을 때(401) 새 토큰 */
  refreshToken: () => Promise<string | null>
}

/**
 * 그 기기(Web Playback SDK)에서 곡을 처음부터 재생하라고 Spotify Web API에 보낸다 (BE docs/API.md 4.13절).
 * 우리 BE가 아니라 Spotify로 가는 요청이라 `apiClient`(쿠키, 우리 오류 형식)를 쓰지 않는다. `fetch`를 쓸 수 있는 곳이 `shared/api`라 여기에 둔다.
 * - 2xx: 재생. 401: 토큰을 새로 받아 한 번 더. 403(등록에서 빠진 계정 등)·그 밖의 실패: 재생할 수 없음.
 */
export async function playTrack({
  deviceId,
  trackId,
  getToken,
  refreshToken,
}: PlayTrackOptions): Promise<PlayResult> {
  const url = `${PLAY_URL}?device_id=${encodeURIComponent(deviceId)}`
  const body = JSON.stringify({ uris: [`spotify:track:${trackId}`], position_ms: 0 })
  const send = (token: string) =>
    fetch(url, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
    })

  try {
    const token = await getToken()
    if (!token) return 'unavailable'
    let response = await send(token)
    if (response.status === 401) {
      const fresh = await refreshToken()
      if (!fresh) return 'unavailable'
      response = await send(fresh)
    }
    return response.ok ? 'playing' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}
