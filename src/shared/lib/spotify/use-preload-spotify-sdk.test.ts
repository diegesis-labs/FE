import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadSpotifySdk } from './load-sdk'
import { usePreloadSpotifySdk } from './use-preload-spotify-sdk'

vi.mock('./load-sdk', () => ({ loadSpotifySdk: vi.fn(() => Promise.resolve({})) }))

afterEach(() => {
  vi.mocked(loadSpotifySdk).mockClear()
})

describe('usePreloadSpotifySdk', () => {
  it('켜져 있으면(연결함) SDK를 불러 둔다', () => {
    renderHook(() => usePreloadSpotifySdk(true))

    expect(loadSpotifySdk).toHaveBeenCalledTimes(1)
  })

  it('꺼져 있으면(연결 안 함·확인 중) 부르지 않고, 켜지면 그때 부른다', () => {
    const { rerender } = renderHook((enabled: boolean) => usePreloadSpotifySdk(enabled), {
      initialProps: false,
    })
    expect(loadSpotifySdk).not.toHaveBeenCalled()

    rerender(true)
    expect(loadSpotifySdk).toHaveBeenCalledTimes(1)
  })

  it('받지 못해도 오류를 내지 않는다', async () => {
    vi.mocked(loadSpotifySdk).mockRejectedValueOnce(new Error('blocked'))

    renderHook(() => usePreloadSpotifySdk(true))
    await Promise.resolve()

    expect(loadSpotifySdk).toHaveBeenCalledTimes(1)
  })
})
