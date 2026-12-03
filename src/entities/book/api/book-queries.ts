import { queryOptions } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'

import type { BookDetail, BookListResponse, Chapter } from '../model/types'

export const bookKeys = {
  all: ['books'] as const,
  detail: (bookId: string) => ['books', bookId] as const,
  // 버전마다 키를 나눈다. 책이 다시 적재되면 키가 바뀌어 옛 본문과 새 본문이 섞이지 않는다.
  chapter: (bookId: string, versionNo: number, chapterNo: number) =>
    ['books', bookId, 'versions', versionNo, 'chapters', chapterNo] as const,
}

/** 받은 챕터의 버전이 요청한 버전과 다르다. 읽는 도중 책이 다시 적재된 것이다 (BE docs/API.md 4.5절). */
export class BookVersionChangedError extends Error {
  readonly bookId: string
  readonly expected: number
  readonly received: number

  constructor(bookId: string, expected: number, received: number) {
    super(`책 ${bookId}의 버전이 ${expected}에서 ${received}로 바뀌었습니다.`)
    this.name = 'BookVersionChangedError'
    this.bookId = bookId
    this.expected = expected
    this.received = received
  }
}

export const bookListQuery = () =>
  queryOptions({
    queryKey: bookKeys.all,
    queryFn: () => apiClient.get<BookListResponse>('/books'),
    select: (data) => data.books,
  })

export const bookDetailQuery = (bookId: string) =>
  queryOptions({
    queryKey: bookKeys.detail(bookId),
    queryFn: () => apiClient.get<BookDetail>(`/books/${encodeURIComponent(bookId)}`),
  })

/** 책 정보의 `version_no` 버전의 챕터. BE는 언제나 최신 버전을 주므로, 다르면 책 정보부터 다시 받는다. */
export const chapterQuery = (bookId: string, versionNo: number, chapterNo: number) =>
  queryOptions({
    queryKey: bookKeys.chapter(bookId, versionNo, chapterNo),
    queryFn: async ({ client }) => {
      const chapter = await apiClient.get<Chapter>(
        `/books/${encodeURIComponent(bookId)}/chapters/${chapterNo}`,
      )
      if (chapter.version_no === versionNo) return chapter

      // 받은 본문은 그 버전의 키에 넣어 둔다. 책 정보가 새 버전이 되면 같은 챕터를 다시 요청하지 않는다.
      client.setQueryData(bookKeys.chapter(bookId, chapter.version_no, chapterNo), chapter)
      // 챕터 키도 ['books', bookId]로 시작하므로 exact로 책 정보만 무효화한다.
      // 미리 받던 챕터 여럿이 함께 여기에 오면, 이미 다시 받는 중인 책 정보를 취소하지 않고 그 결과를 쓴다.
      void client.invalidateQueries(
        { queryKey: bookKeys.detail(bookId), exact: true },
        { cancelRefetch: false },
      )
      throw new BookVersionChangedError(bookId, versionNo, chapter.version_no)
    },
    // 챕터 본문은 바뀌지 않는다. 버전이 바뀌면 키가 바뀐다.
    staleTime: Infinity,
  })
