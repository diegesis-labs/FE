import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MUSIC_DOCK_STORAGE_KEY } from '../lib/music-dock'
import { useMusicDock } from './use-music-dock'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('useMusicDock (Phase 39)', () => {
  it('저장한 값이 없으면 접힌 채로 시작한다', () => {
    const { result } = renderHook(() => useMusicDock())

    expect(result.current.open).toBe(false)
  })

  it('누르면 펼치고 다시 누르면 접으며, 그때마다 저장한다', () => {
    const { result } = renderHook(() => useMusicDock())

    act(() => result.current.toggle())
    expect(result.current.open).toBe(true)
    expect(localStorage.getItem(MUSIC_DOCK_STORAGE_KEY)).toBe('open')

    act(() => result.current.toggle())
    expect(result.current.open).toBe(false)
    expect(localStorage.getItem(MUSIC_DOCK_STORAGE_KEY)).toBe('closed')
  })

  it('저장한 값으로 시작한다 (다시 들어와도 마지막 상태)', () => {
    localStorage.setItem(MUSIC_DOCK_STORAGE_KEY, 'open')
    const { result } = renderHook(() => useMusicDock())

    expect(result.current.open).toBe(true)
  })

  it('localStorage를 쓸 수 없어도(시크릿 모드) 접힘으로 시작하고 누르면 펼쳐진다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    const { result } = renderHook(() => useMusicDock())
    expect(result.current.open).toBe(false)

    act(() => result.current.toggle())
    expect(result.current.open).toBe(true)
  })
})
