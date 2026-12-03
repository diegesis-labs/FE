import { queryOptions } from '@tanstack/react-query'

import { apiClient } from '@/shared/api'

import type {
  AdminBookDetail,
  AdminBookListResponse,
  AdminBookVersionDetail,
  AdminChapter,
} from '../model/admin-types'

const bookPath = (bookId: string) => `/admin/books/${encodeURIComponent(bookId)}`

/** 관리자 조회의 쿼리 키. 독자용(`['books', ...]`)과 섞이지 않는다 */
export const adminBookKeys = {
  all: ['admin', 'books'] as const,
  detail: (bookId: string) => ['admin', 'books', bookId] as const,
  version: (bookId: string, versionNo: number) =>
    ['admin', 'books', bookId, 'versions', versionNo] as const,
  chapter: (bookId: string, versionNo: number, chapterNo: number) =>
    ['admin', 'books', bookId, 'versions', versionNo, 'chapters', chapterNo] as const,
}

export const adminBookListQuery = () =>
  queryOptions({
    queryKey: adminBookKeys.all,
    queryFn: () => apiClient.get<AdminBookListResponse>('/admin/books'),
    select: (data) => data.books,
  })

export const adminBookDetailQuery = (bookId: string) =>
  queryOptions({
    queryKey: adminBookKeys.detail(bookId),
    queryFn: () => apiClient.get<AdminBookDetail>(bookPath(bookId)),
  })

export const adminBookVersionQuery = (bookId: string, versionNo: number) =>
  queryOptions({
    queryKey: adminBookKeys.version(bookId, versionNo),
    queryFn: () =>
      apiClient.get<AdminBookVersionDetail>(`${bookPath(bookId)}/versions/${versionNo}`),
  })

export const adminChapterQuery = (bookId: string, versionNo: number, chapterNo: number) =>
  queryOptions({
    queryKey: adminBookKeys.chapter(bookId, versionNo, chapterNo),
    queryFn: () =>
      apiClient.get<AdminChapter>(
        `${bookPath(bookId)}/versions/${versionNo}/chapters/${chapterNo}`,
      ),
  })
