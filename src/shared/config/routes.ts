const segment = (value: string) => encodeURIComponent(value)

/** 관리자 화면의 주소 (Phase 25). 라우트 정의는 app/router/router.tsx */
export const adminRoutes = {
  home: '/admin',
  book: (bookId: string) => `/admin/books/${segment(bookId)}`,
  version: (bookId: string, versionNo: number) =>
    `/admin/books/${segment(bookId)}/versions/${versionNo}`,
  chapter: (bookId: string, versionNo: number, chapterNo: number) =>
    `/admin/books/${segment(bookId)}/versions/${versionNo}/chapters/${chapterNo}`,
}
