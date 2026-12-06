import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { VIEW_SETTINGS_STORAGE_KEY } from '../lib/view-settings'
import { useViewSettings } from './use-view-settings'

// 첫 방문 기본값을 정하는 데스크톱 크기 조건
const media = vi.hoisted(() => ({ desktop: false }))
vi.mock('@/shared/lib/dom', () => ({ useMediaQuery: () => media.desktop }))

const saved = () => JSON.parse(localStorage.getItem(VIEW_SETTINGS_STORAGE_KEY) ?? 'null') as unknown
const save = (value: unknown) =>
  localStorage.setItem(VIEW_SETTINGS_STORAGE_KEY, JSON.stringify(value))

function setup() {
  const { result } = renderHook(() => useViewSettings())
  return { result, current: () => result.current }
}

beforeEach(() => {
  localStorage.clear()
  media.desktop = false
})

describe('useViewSettings 처음 값', () => {
  it('첫 방문이 데스크톱 크기면 두 쪽이고, 정한 값을 바로 저장한다', () => {
    media.desktop = true
    const { current } = setup()

    expect(current().settings).toEqual({ pagesPerView: 2, fontScale: 1 })
    expect(saved()).toEqual({ pagesPerView: 2, fontScale: 1 })
  })

  it('첫 방문이 데스크톱 크기가 아니면 한 쪽', () => {
    const { current } = setup()

    expect(current().settings).toEqual({ pagesPerView: 1, fontScale: 1 })
  })

  it('저장값이 있으면 창 크기와 관계없이 그 값을 쓴다', () => {
    media.desktop = true
    save({ pagesPerView: 1, fontScale: 1.25 })
    const { current } = setup()

    expect(current().settings).toEqual({ pagesPerView: 1, fontScale: 1.25 })
  })

  it('저장값이 망가졌으면 첫 방문처럼 정한다', () => {
    localStorage.setItem(VIEW_SETTINGS_STORAGE_KEY, '{"pagesPerView":3}')
    const { current } = setup()

    expect(current().settings).toEqual({ pagesPerView: 1, fontScale: 1 })
  })
})

describe('useViewSettings 확정 수', () => {
  it('쪽 보기를 누르면 바로 확정 1번, 같은 값을 다시 누르면 그대로', () => {
    const { current } = setup()

    act(() => current().setPagesPerView(2))
    expect(current().settingsCommit).toBe(1)
    expect(current().settings.pagesPerView).toBe(2)
    expect(saved()).toEqual({ pagesPerView: 2, fontScale: 1 })

    act(() => current().setPagesPerView(2))
    expect(current().settingsCommit).toBe(1)
  })

  it('글자 크기는 창을 닫을 때 확정한다. 여러 번 바꿔도 1번', () => {
    const { current } = setup()

    act(() => current().setOpen(true))
    expect(current().open).toBe(true)
    act(() => current().stepFont(1))
    act(() => current().stepFont(1))
    expect(current().settings.fontScale).toBe(1.25)
    expect(saved()).toEqual({ pagesPerView: 1, fontScale: 1.25 })
    expect(current().settingsCommit).toBe(0)

    act(() => current().setOpen(false))
    expect(current().open).toBe(false)
    expect(current().settingsCommit).toBe(1)
  })

  it('창을 열 때와 같은 크기로 돌아와 닫으면 확정하지 않는다', () => {
    const { current } = setup()

    act(() => current().setOpen(true))
    act(() => current().stepFont(1))
    act(() => current().stepFont(-1))
    act(() => current().setOpen(false))

    expect(current().settingsCommit).toBe(0)
  })

  it('끝 단계에서 더 누르면 크기가 그대로라 확정하지 않는다', () => {
    save({ pagesPerView: 1, fontScale: 1.5 })
    const { current } = setup()

    act(() => current().setOpen(true))
    act(() => current().stepFont(1))
    act(() => current().setOpen(false))

    expect(current().settings.fontScale).toBe(1.5)
    expect(current().settingsCommit).toBe(0)
  })
})
