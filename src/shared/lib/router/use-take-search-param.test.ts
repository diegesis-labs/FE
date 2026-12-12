import { act, renderHook } from '@testing-library/react'
import { createElement, type ReactNode, StrictMode } from 'react'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router'
import { describe, expect, it } from 'vitest'

import { useTakeSearchParam } from './use-take-search-param'

function setup(url: string, strict = false) {
  const wrapper = ({ children }: { children: ReactNode }) => {
    const router = createElement(MemoryRouter, { initialEntries: [url] }, children)
    return strict ? createElement(StrictMode, null, router) : router
  }
  return renderHook(
    () => ({
      value: useTakeSearchParam('spotify'),
      search: useLocation().search,
      navigation: useNavigationType(),
    }),
    { wrapper },
  )
}

describe('useTakeSearchParam', () => {
  it('값을 읽고 주소에서 그 쿼리만 replace로 지운다. 지운 뒤에도 읽은 값은 남는다', async () => {
    const { result } = setup('/?spotify=connected&page=2')
    await act(() => Promise.resolve())

    expect(result.current.value).toBe('connected')
    expect(result.current.search).toBe('?page=2')
    expect(result.current.navigation).toBe('REPLACE')
  })

  it('쿼리가 없으면 null이고 주소를 바꾸지 않는다', async () => {
    const { result } = setup('/?page=2')
    await act(() => Promise.resolve())

    expect(result.current.value).toBeNull()
    expect(result.current.search).toBe('?page=2')
    expect(result.current.navigation).toBe('POP')
  })

  it('StrictMode에서도 읽은 값을 잃지 않는다', async () => {
    const { result } = setup('/?spotify=failed', true)
    await act(() => Promise.resolve())

    expect(result.current.value).toBe('failed')
    expect(result.current.search).toBe('')
  })
})
