import { MutationObserver, QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { BookDetail, ReadingPosition } from '../model/types'
import { bookKeys } from './book-queries'
import { lastPositionMutation } from './last-position'

const noContent = () => new Response(null, { status: 204 })

const book: BookDetail = {
  id: 'book-1',
  title: '책',
  author: null,
  language: 'ko',
  version_no: 1,
  chapters: [{ chapter_no: 1, title: '1장', first_sentence_idx: 0, last_sentence_idx: 99 }],
  last_position: { chapter_no: 1, first_sentence_idx: 0 },
}

function save(client: QueryClient, bookId: string, position: ReadingPosition) {
  return new MutationObserver(client, lastPositionMutation(bookId)).mutate(position)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('lastPositionMutation', () => {
  it('책의 읽은 위치 주소로 챕터와 기준 문장을 PUT 한다', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(noContent()))
    vi.stubGlobal('fetch', fetchMock)

    await save(new QueryClient(), 'book-1', { chapter_no: 2, first_sentence_idx: 140 })

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(new URL(String(url)).pathname).toBe('/api/books/book-1/last-position')
    expect(init?.method).toBe('PUT')
    expect(JSON.parse(String(init?.body))).toEqual({ chapter_no: 2, first_sentence_idx: 140 })
  })

  it('저장하면 책 정보 캐시의 last_position만 바꾼다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.resolve(noContent())),
    )
    const client = new QueryClient()
    client.setQueryData(bookKeys.detail('book-1'), book)

    await save(client, 'book-1', { chapter_no: 2, first_sentence_idx: 140 })

    expect(client.getQueryData(bookKeys.detail('book-1'))).toEqual({
      ...book,
      last_position: { chapter_no: 2, first_sentence_idx: 140 },
    })
  })

  it('책 정보 캐시가 없으면 만들지 않는다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => Promise.resolve(noContent())),
    )
    const client = new QueryClient()

    await save(client, 'book-1', { chapter_no: 2, first_sentence_idx: 140 })

    expect(client.getQueryData(bookKeys.detail('book-1'))).toBeUndefined()
  })

  it('같은 책의 저장은 앞 요청이 끝난 뒤에 보낸다', async () => {
    let finishFirst: (response: Response) => void = () => {}
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockImplementation(() => Promise.resolve(noContent()))
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()
    client.setQueryData(bookKeys.detail('book-1'), book)

    const first = save(client, 'book-1', { chapter_no: 1, first_sentence_idx: 10 })
    const second = save(client, 'book-1', { chapter_no: 1, first_sentence_idx: 20 })
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    // 뒤의 저장은 보내지 않고 앞 요청을 기다린다
    const [, waiting] = client.getMutationCache().getAll()
    expect(waiting?.state).toMatchObject({ status: 'pending', isPaused: true })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    finishFirst(noContent())
    await Promise.all([first, second])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // 늦게 보낸 값이 남는다
    expect(client.getQueryData<BookDetail>(bookKeys.detail('book-1'))?.last_position).toEqual({
      chapter_no: 1,
      first_sentence_idx: 20,
    })
  })

  it('실패하면 다시 보내지 않고 캐시도 바꾸지 않는다', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ code: 'INTERNAL', message: '실패' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)
    const client = new QueryClient()
    client.setQueryData(bookKeys.detail('book-1'), book)

    await expect(
      save(client, 'book-1', { chapter_no: 2, first_sentence_idx: 140 }),
    ).rejects.toThrow()

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(client.getQueryData(bookKeys.detail('book-1'))).toEqual(book)
  })
})
