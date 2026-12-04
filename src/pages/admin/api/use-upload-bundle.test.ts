import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { useUploadBundle } from './use-upload-bundle'

const MUSIC_RESPONSE = {
  bundle_type: 'music',
  music: {
    track_count: 1,
    new_track_count: 1,
    segment_count: 3,
    tracks: [{ id: 'track_0001100', version_no: 1 }],
  },
  ignored_fields: [],
  normalized_embeddings: [],
}

function setup() {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify(MUSIC_RESPONSE), {
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    ),
  )
  const queryClient = new QueryClient()
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children)
  const { result } = renderHook(() => useUploadBundle(), { wrapper })
  return { result, invalidate }
}

const invalidatedKeys = (invalidate: ReturnType<typeof setup>['invalidate']) =>
  invalidate.mock.calls.map(([filters]) => filters?.queryKey)

describe('useUploadBundle', () => {
  it('업로드에 성공하면 책 조회와 관리자의 책·곡 조회를 다시 받는다', async () => {
    const { result, invalidate } = setup()

    act(() => result.current.upload(new File(['zip'], 'music.zip'), () => {}))
    await waitFor(() => expect(result.current.latest?.status).toBe('success'))

    expect(invalidatedKeys(invalidate)).toEqual(
      expect.arrayContaining([['books'], ['admin', 'books'], ['admin', 'tracks']]),
    )
  })
})
