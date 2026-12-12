import { type QueryClient, queryOptions } from '@tanstack/react-query'

import { ApiError, apiClient } from '@/shared/api'

import type { SpotifyToken } from '../model/types'

export const spotifyKeys = {
  all: ['spotify'] as const,
  token: ['spotify', 'token'] as const,
}

/** 만료까지 이만큼 남으면 새로 받는다 */
const REFRESH_BEFORE_MS = 5 * 60_000

/**
 * 재생용 access token. 연결하지 않은 사용자(`404 SPOTIFY_NOT_CONNECTED`)면 null이다.
 * 연결했는지만 묻는 경로가 없어서 연결 상태도 이 값으로 안다 (BE docs/API.md 4.13절).
 * 토큰은 쿼리 캐시(메모리)에만 둔다. `localStorage`에 두지 않는다.
 */
async function fetchSpotifyToken(): Promise<SpotifyToken | null> {
  try {
    return await apiClient.post<SpotifyToken>('/spotify/token')
  } catch (error) {
    if (error instanceof ApiError && error.code === 'SPOTIFY_NOT_CONNECTED') return null
    throw error
  }
}

export const spotifyTokenQuery = () =>
  queryOptions({
    queryKey: spotifyKeys.token,
    queryFn: fetchSpotifyToken,
    // 토큰은 만료 5분 전까지 그대로 쓴다. 연결 안 됨(null)은 물을 때마다 다시 본다.
    staleTime: (query) => {
      const token = query.state.data
      if (!token) return 0
      return Math.max(0, Date.parse(token.expires_at) - Date.now() - REFRESH_BEFORE_MS)
    },
    retry: false,
  })

/** 쓸 수 있는 토큰. 받아 둔 것이 만료 5분 전보다 이르면 그대로, 아니면 새로 받는다 */
export const getSpotifyToken = (client: QueryClient) => client.fetchQuery(spotifyTokenQuery())

/** Spotify가 토큰을 거절했을 때(401) 받아 둔 것과 상관없이 새로 받는다 */
export const refreshSpotifyToken = (client: QueryClient) =>
  client.fetchQuery({ ...spotifyTokenQuery(), staleTime: 0 })
