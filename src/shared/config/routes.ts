const segment = (value: string) => encodeURIComponent(value)

/** 관리자 화면의 주소 (Phase 25, 곡은 Phase 28). 라우트 정의는 app/router/router.tsx */
export const adminRoutes = {
  home: '/admin',
  book: (bookId: string) => `/admin/books/${segment(bookId)}`,
  version: (bookId: string, versionNo: number) =>
    `/admin/books/${segment(bookId)}/versions/${versionNo}`,
  chapter: (bookId: string, versionNo: number, chapterNo: number) =>
    `/admin/books/${segment(bookId)}/versions/${versionNo}/chapters/${chapterNo}`,
  /** 적재된 곡 목록. `search`는 `?sort=recent`처럼 `?`로 시작하는 쿼리 */
  tracks: (search = '') => `/admin/tracks${search}`,
  track: (trackId: string) => `/admin/tracks/${segment(trackId)}`,
  trackVersion: (trackId: string, versionNo: number) =>
    `/admin/tracks/${segment(trackId)}/versions/${versionNo}`,
}
