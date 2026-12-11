import { mutationOptions } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'

import type { BookDetail, ReadingPosition } from '../model/types'
import { bookKeys } from './book-queries'

/**
 * 읽은 위치 저장 (BE docs/API.md 4.7절 `PUT /api/books/{id}/last-position`).
 * - 같은 책의 저장은 `scope`로 차례대로 보낸다. 빨리 넘겨도 늦게 보낸 값이 먼저 보낸 값에 덮이지 않는다.
 * - 저장하면 책 정보 캐시의 `last_position`도 바꾼다. 책 목록으로 나갔다 다시 열 때 옛 위치로 열리지 않게 한다.
 * - 실패해도 다시 보내지 않는다. 다음 넘김에서 다시 저장된다 (Phase 33 C).
 */
export const lastPositionMutation = (bookId: string) =>
  mutationOptions({
    mutationKey: [...bookKeys.detail(bookId), 'last-position'],
    mutationFn: (position: ReadingPosition) =>
      apiClient.put<void>(`/books/${encodeURIComponent(bookId)}/last-position`, position),
    scope: { id: `last-position:${bookId}` },
    retry: false,
    onSuccess: (_data, position, _onMutateResult, { client }) => {
      client.setQueryData<BookDetail>(bookKeys.detail(bookId), (book) =>
        book ? { ...book, last_position: position } : book,
      )
    },
  })
