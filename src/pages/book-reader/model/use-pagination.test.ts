import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { Chapter } from '@/entities/book'

import type { PageGeometry } from '../lib/geometry'
import { usePagination } from './use-pagination'

const CHAPTER: Chapter = {
  book_id: 'b1',
  version_no: 1,
  chapter_no: 1,
  title: '1장',
  paragraphs: [{ paragraph_idx: 0, sentences: [{ idx: 0, text: '문장.' }] }],
}

/** 쪽 크기는 같고 본문 글자 크기만 다른 geometry */
const geometry = (fontSize: number): PageGeometry => ({
  pageWidth: 600,
  pageHeight: 720,
  gap: 80,
  pageStride: 680,
  pagesPerView: 1,
  fontSize,
  padTop: 40,
  padBottom: 56,
  viewportWidth: 600,
})

function setup(fontSize: number) {
  const hook = renderHook(
    ({ g, fontsVersion }: { g: PageGeometry; fontsVersion: number }) =>
      usePagination(CHAPTER, g, fontsVersion),
    { initialProps: { g: geometry(fontSize), fontsVersion: 0 } },
  )
  // jsdom에는 배치가 없어 쪽 하나짜리 표가 나온다. 여기서는 표의 조건(key)만 본다.
  const measure = () => act(() => hook.result.current.measureRef(document.createElement('div')))
  return { ...hook, measure }
}

describe('usePagination', () => {
  it('쪽 크기가 같아도 글자 크기가 바뀌면 옛 쪽 표를 쓰지 않고 다시 잰다', () => {
    const { result, rerender, measure } = setup(16)
    measure()
    const before = result.current.layout?.key
    expect(before).toBeDefined()

    rerender({ g: geometry(20), fontsVersion: 0 })
    expect(result.current.layout).toBeNull()

    measure()
    expect(result.current.layout?.key).not.toBe(before)
  })

  it('글꼴 조각만 새로 받았으면 다시 잴 때까지 옛 쪽 표를 쓴다', () => {
    const { result, rerender, measure } = setup(16)
    measure()
    const before = result.current.layout

    rerender({ g: geometry(16), fontsVersion: 1 })
    expect(result.current.layout).toBe(before)
  })

  it('쪽 표를 새로 재면 onMeasured에 그 표를 넘기고, 같은 조건이면 다시 재지 않는다', () => {
    const onMeasured = vi.fn()
    const { result, rerender } = renderHook(
      ({ g }: { g: PageGeometry }) => usePagination(CHAPTER, g, 0, onMeasured),
      { initialProps: { g: geometry(16) } },
    )
    const element = document.createElement('div')

    act(() => result.current.measureRef(element))
    expect(onMeasured).toHaveBeenCalledTimes(1)
    expect(onMeasured).toHaveBeenCalledWith(result.current.layout)

    // 다른 이유로 ref가 다시 붙어도 조건이 같으면 다시 재지 않는다.
    act(() => result.current.measureRef(element))
    expect(onMeasured).toHaveBeenCalledTimes(1)

    rerender({ g: geometry(20) })
    act(() => result.current.measureRef(element))
    expect(onMeasured).toHaveBeenCalledTimes(2)
    expect(onMeasured).toHaveBeenLastCalledWith(result.current.layout)
  })
})
