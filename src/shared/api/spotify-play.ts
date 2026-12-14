const PLAY_URL = 'https://api.spotify.com/v1/me/player/play'

/** 재생됨, 재생할 수 없음, 다시 보내도 기기가 없음(404, 기기를 다시 만들 때) */
export type PlayResult = 'playing' | 'unavailable' | 'no_device'

/** 재생 요청이 404(기기 없음)일 때 다시 보내기까지 기다리는 시간 (Phase 36) */
export const DEVICE_RETRY_MS = 1000

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

type PlayTrackOptions = {
  deviceId: string
  trackId: string
  getToken: () => Promise<string | null>
  /** Spotify가 토큰을 거절했을 때(401) 새 토큰 */
  refreshToken: () => Promise<string | null>
  /** 404 뒤 기다린 다음, 아직 이 곡을 재생하려는지. false면 다시 보내지 않는다. 없으면 언제나 다시 보낸다 */
  shouldRetry?: () => boolean
}

/**
 * 그 기기(Web Playback SDK)에서 곡을 처음부터 재생하라고 Spotify Web API에 보낸다 (BE docs/API.md 4.13절).
 * 우리 BE가 아니라 Spotify로 가는 요청이라 `apiClient`(쿠키, 우리 오류 형식)를 쓰지 않는다. `fetch`를 쓸 수 있는 곳이 `shared/api`라 여기에 둔다.
 * - 2xx: 재생. 401: 토큰을 새로 받아 한 번 더. 403(등록에서 빠진 계정 등)·그 밖의 실패: 재생할 수 없음.
 * - 404(Device not found): SDK가 기기 ID를 준 뒤에도 Spotify 서버가 그 기기를 아직 모를 수 있어서,
 *   `DEVICE_RETRY_MS` 뒤 마지막에 쓴 토큰으로 한 번만 더 보낸다. 그때 `shouldRetry`가 false면 보내지 않는다 (Phase 36).
 *   다시 보내도 404면 기기가 사라졌다고 보고 `no_device`를 돌려준다. 재생기가 기기를 다시 만든다 (Phase 37).
 */
export async function playTrack({
  deviceId,
  trackId,
  getToken,
  refreshToken,
  shouldRetry = () => true,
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
    let token = await getToken()
    if (!token) return 'unavailable'
    let response = await send(token)
    if (response.status === 401) {
      token = await refreshToken()
      if (!token) return 'unavailable'
      response = await send(token)
    }
    if (response.status === 404) {
      await wait(DEVICE_RETRY_MS)
      if (!shouldRetry()) return 'unavailable'
      response = await send(token)
      if (response.status === 404) return 'no_device'
    }
    return response.ok ? 'playing' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}
