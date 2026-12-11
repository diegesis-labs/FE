import { useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { getSpotifyToken, refreshSpotifyToken } from '@/entities/spotify'
import { useTakeSearchParam } from '@/shared/lib/router'
import { useSpotifyPlayer } from '@/shared/lib/spotify'
import { Button } from '@/shared/ui/button'

import { readSpotifyResult } from '../lib/result'

const noop = () => {}

/**
 * Spotify 연결을 마치고 돌아온 홈(`/?spotify=…`)의 안내 (Phase 34 B).
 * 쿼리는 읽은 뒤 주소에서 지운다. 새로고침에 다시 뜨지 않는다.
 * 닫으면 누른 버튼이 사라지므로 `onClosed`에서 포커스를 옮긴다(보통 페이지 제목).
 */
export function SpotifyResultNotice({ onClosed }: { onClosed?: () => void }) {
  const result = readSpotifyResult(useTakeSearchParam('spotify'))
  const [closed, setClosed] = useState(false)
  if (result === null || closed) return null

  const close = () => {
    setClosed(true)
    onClosed?.()
  }
  if (result === 'connected') return <ConnectedNotice onClose={close} />
  return (
    <Notice role="alert" onClose={close}>
      {result === 'not_registered'
        ? '이 Spotify 계정은 앱에 등록되어 있지 않아 지정 곡을 들을 수 없습니다.'
        : 'Spotify를 연결하지 못했습니다. 다시 연결해 주세요.'}
    </Notice>
  )
}

/**
 * 연결했으면 곧바로 재생 기기를 만들어 본다. Premium이 아니면(또는 이 브라우저가 SDK를 지원하지 않으면) 여기서 안다.
 * 안내를 닫거나 홈을 떠나면 기기를 끊는다.
 */
function ConnectedNotice({ onClose }: { onClose: () => void }) {
  const client = useQueryClient()
  const [unusable, setUnusable] = useState(false)
  const player = useSpotifyPlayer({
    enabled: !unusable,
    target: null,
    getToken: () => getSpotifyToken(client).then((value) => value?.access_token ?? null),
    refreshToken: () => refreshSpotifyToken(client).then((value) => value?.access_token ?? null),
    onEnded: noop,
    onUnavailable: noop,
    onBlocked: noop,
    onUnusable: () => setUnusable(true),
  })

  if (unusable) {
    return (
      <Notice role="alert" onClose={onClose}>
        Spotify Premium 계정이 아니거나 이 브라우저에서 재생할 수 없어 지정 곡을 재생할 수 없습니다.
        연결은 그대로 두었습니다.
      </Notice>
    )
  }
  return (
    <Notice role="status" onClose={onClose}>
      {player.ready
        ? 'Spotify를 연결했습니다. 지정 곡이 있는 장면에서 Spotify로 재생합니다.'
        : '연결을 확인하는 중입니다.'}
    </Notice>
  )
}

/** 로그인 화면의 안내와 같은 모양. 실패는 `alert`, 성공·진행은 `status` */
function Notice({
  role,
  onClose,
  children,
}: {
  role: 'alert' | 'status'
  onClose: () => void
  children: ReactNode
}) {
  return (
    <div className="flex items-start justify-between gap-2 bg-accent py-2 ps-4 pe-2 text-foreground">
      <p role={role} className="py-2 text-sm">
        {children}
      </p>
      <Button variant="ghost" size="icon" aria-label="안내 닫기" onClick={onClose}>
        <X aria-hidden />
      </Button>
    </div>
  )
}
