import { useMutation, useQuery } from '@tanstack/react-query'

import { connectSpotify, disconnectSpotifyMutation, spotifyTokenQuery } from '@/entities/spotify'
import { Button } from '@/shared/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

/**
 * 헤더의 `Spotify` 버튼과 작은 창 (Phase 34 A). 창을 열 때 토큰 경로로 연결 상태를 안다.
 * 연결은 선택이다(D-67). 연결하지 않아도 우리 음원으로 읽을 수 있다.
 */
export function SpotifyMenu() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm">
          Spotify
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Spotify 연결" className="space-y-3">
        <SpotifyStatus />
      </PopoverContent>
    </Popover>
  )
}

/** 창이 열릴 때만 그려진다. 그래서 토큰은 창을 열 때 묻는다 */
function SpotifyStatus() {
  const token = useQuery(spotifyTokenQuery())
  const connect = useMutation({ mutationFn: () => connectSpotify() })
  const disconnect = useMutation(disconnectSpotifyMutation())

  if (token.isPending) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        연결 상태를 확인하는 중입니다.
      </p>
    )
  }

  if (token.isError) {
    return (
      <>
        <p role="alert" className="text-sm">
          Spotify 상태를 확인하지 못했습니다.
        </p>
        <Button variant="outline" size="sm" onClick={() => void token.refetch()}>
          다시 시도
        </Button>
      </>
    )
  }

  if (token.data === null) {
    return (
      <>
        <p className="text-sm">지정 곡을 Spotify로 들으려면 연결하세요.</p>
        {connect.isError && (
          <p role="alert" className="text-sm text-destructive">
            Spotify 연결을 시작하지 못했습니다. 다시 시도해 주세요.
          </p>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            if (!connect.isPending) connect.mutate()
          }}
          // 요청 중에도 포커스를 남긴다 (Phase 20)
          aria-disabled={connect.isPending}
          aria-busy={connect.isPending}
        >
          Spotify 연결
        </Button>
      </>
    )
  }

  return (
    <>
      <p className="text-sm">Spotify에 연결했습니다.</p>
      {disconnect.isError && (
        <p role="alert" className="text-sm text-destructive">
          연결을 끊지 못했습니다. 다시 시도해 주세요.
        </p>
      )}
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          if (!disconnect.isPending) disconnect.mutate()
        }}
        aria-disabled={disconnect.isPending}
        aria-busy={disconnect.isPending}
      >
        연결 끊기
      </Button>
    </>
  )
}
