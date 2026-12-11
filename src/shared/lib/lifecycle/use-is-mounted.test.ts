import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useIsMounted } from './use-is-mounted'

describe('useIsMounted', () => {
  it('붙어 있는 동안 true, 떨어지면 false를 돌려준다', () => {
    const { result, unmount } = renderHook(() => useIsMounted())
    const isMounted = result.current

    expect(isMounted()).toBe(true)
    unmount()
    expect(isMounted()).toBe(false)
  })

  it('StrictMode가 떼었다 다시 붙여도 true다', () => {
    const { result } = renderHook(() => useIsMounted(), { reactStrictMode: true })

    expect(result.current()).toBe(true)
  })

  it('처음 그리는 중(Effect 전)에 부른 처리기가 나중에 물어도 붙어 있으면 true다', () => {
    let early: (() => boolean) | null = null
    renderHook(() => {
      const isMounted = useIsMounted()
      early ??= isMounted
      return isMounted
    })

    expect(early?.()).toBe(true)
  })
})
