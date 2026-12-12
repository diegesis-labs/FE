import { mutationOptions } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'

import { spotifyKeys } from './token'

/**
 * Spotify 연결을 시작한다. 받은 동의 화면 주소로 화면을 옮긴다 (고치지 않는다, BE docs/API.md 4.13절).
 * 결과는 Spotify와 BE를 거쳐 `/?spotify=…`로 돌아온다.
 */
export async function connectSpotify(
  navigate: (url: string) => void = (url) => window.location.assign(url),
) {
  const { authorization_url } = await apiClient.post<{ authorization_url: string }>(
    '/spotify/connect',
  )
  navigate(authorization_url)
}

/** Spotify 연결을 끊는다. 받아 둔 토큰을 버리고 연결하지 않은 상태(null)로 둔다 */
export const disconnectSpotifyMutation = () =>
  mutationOptions({
    mutationKey: [...spotifyKeys.all, 'disconnect'],
    mutationFn: () => apiClient.delete<void>('/spotify/connection'),
    retry: false,
    onSuccess: (_data, _variables, _onMutateResult, { client }) => {
      client.setQueryData(spotifyKeys.token, null)
    },
  })
