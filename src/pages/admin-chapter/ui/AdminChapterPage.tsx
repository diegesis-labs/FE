import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'

import {
  adminBookDetailQuery,
  type AdminChapter,
  adminChapterQuery,
  type AdminChapterMeta,
  adminBookVersionQuery,
} from '@/entities/book'
import { adminRoutes } from '@/shared/config'
import { useDocumentTitle } from '@/shared/lib/dom'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'
import { PageTrail } from '@/shared/ui/page-trail'

import { groupByScene } from '../lib/group-by-scene'
import { SegmentBlock } from './SegmentBlock'

/** 버전 하나의 챕터 본문과 그 챕터에 걸친 장면 (BE docs/API.md 4.11절) */
export function AdminChapterPage() {
  const { bookId, versionNo, chapterNo } = useParams()
  // 다른 챕터로 가면 화면을 새로 만든다. 같은 h1 요소가 남으면 앞뒤 챕터로 옮긴 뒤 포커스가 h1로 가지 않고
  // 눌렀던 링크가 사라지며 body로 떨어진다 (app/router/focus-on-navigate.ts).
  return <ChapterScreen key={`${bookId}/${versionNo}/${chapterNo}`} />
}

function ChapterScreen() {
  const params = useParams()
  const bookId = params.bookId ?? ''
  const versionNo = Number(params.versionNo)
  const chapterNo = Number(params.chapterNo)
  // 위치 표시와 앞뒤 챕터에만 쓴다. 버전 요약에서 왔으면 이미 받아 둔 값이다.
  const book = useQuery(adminBookDetailQuery(bookId))
  const version = useQuery(adminBookVersionQuery(bookId, versionNo))
  const chapter = useQuery(adminChapterQuery(bookId, versionNo, chapterNo))

  const bookTitle = book.data?.title ?? bookId
  const versionLabel = `버전 ${params.versionNo ?? ''}`
  const heading = chapter.data?.title ?? `챕터 ${params.chapterNo ?? ''}`
  useDocumentTitle(`${bookTitle} ${versionLabel} ${heading} · 관리자`)

  const chapters = version.data?.chapters ?? []
  const index = chapters.findIndex((c) => c.chapter_no === chapterNo)
  const nav = { prev: chapters[index - 1], next: index >= 0 ? chapters[index + 1] : undefined }
  const chapterLink = (c: AdminChapterMeta) => adminRoutes.chapter(bookId, versionNo, c.chapter_no)

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <PageTrail
          items={[
            { label: '관리자', to: adminRoutes.home },
            { label: bookTitle, to: adminRoutes.book(bookId) },
            { label: versionLabel, to: adminRoutes.version(bookId, versionNo) },
            { label: heading },
          ]}
        />
        <h1 className="font-display text-3xl leading-tight wrap-anywhere md:text-4xl">{heading}</h1>
      </div>

      {chapter.isPending ? (
        <p aria-busy="true">챕터를 불러오는 중입니다.</p>
      ) : chapter.isError ? (
        <ErrorState
          error={chapter.error}
          titles={{ notFound: '이 챕터를 찾을 수 없습니다', failed: '챕터를 불러오지 못했습니다' }}
          onRetry={() => void chapter.refetch()}
          action={
            <Button asChild variant="link">
              <Link to={adminRoutes.version(bookId, versionNo)}>버전 요약으로</Link>
            </Button>
          }
        />
      ) : (
        <>
          <ChapterContent chapter={chapter.data} />
          <nav
            aria-label="챕터 이동"
            className="flex flex-wrap justify-between gap-3 border-t pt-6"
          >
            {nav.prev ? (
              <Button asChild variant="outline">
                <Link to={chapterLink(nav.prev)}>이전: {nav.prev.title}</Link>
              </Button>
            ) : (
              <span />
            )}
            {nav.next && (
              <Button asChild variant="outline">
                <Link to={chapterLink(nav.next)}>다음: {nav.next.title}</Link>
              </Button>
            )}
          </nav>
        </>
      )}
    </div>
  )
}

function ChapterContent({ chapter }: { chapter: AdminChapter }) {
  const segments = groupByScene(chapter)
  const range = { first: chapter.first_sentence_idx, last: chapter.last_sentence_idx }
  const sentenceCount = range.last - range.first + 1

  return (
    <div className="space-y-8">
      <p className="text-muted-foreground tabular-nums">
        문장 {range.first}–{range.last} ({sentenceCount}개) · 걸친 장면 {chapter.scenes.length}개
      </p>
      {chapter.scenes.length === 0 && (
        <p className="font-medium text-destructive">이 챕터에 걸친 장면이 없습니다.</p>
      )}
      <div className="space-y-8">
        {segments.map((segment) => (
          <SegmentBlock
            key={segment.kind === 'scene' ? segment.scene.id : `outside:${segment.first}`}
            segment={segment}
            chapter={range}
          />
        ))}
      </div>
    </div>
  )
}
