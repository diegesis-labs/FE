import { useEffect } from 'react'

import { loadSpotifySdk } from './load-sdk'

/**
 * `enabled`(Spotify를 연결함)면 Web Playback SDK를 미리 받아 둔다 (Phase 37).
 * 책을 누르는 클릭 안에서 바로 재생기를 만들고 깨우려면 그 전에 SDK가 있어야 한다.
 * 받지 못해도 알리지 않는다. 리더가 다시 받아 본다.
 */
export function usePreloadSpotifySdk(enabled: boolean) {
  useEffect(() => {
    if (enabled) void loadSpotifySdk().catch(() => {})
  }, [enabled])
}
