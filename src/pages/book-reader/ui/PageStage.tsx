import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import { BookVersionChangedError } from '@/entities/book'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { ErrorState } from '@/shared/ui/error-state'

import { columnTrackStyle } from '../lib/geometry'
import type { Reader } from '../model/use-reader'
import { useSwipe } from '../model/use-swipe'
import { ChapterBody, ChapterBodySkeleton } from './ChapterBody'

/**
 * 본문 무대. 본문 띠는 CSS 다단으로 쪽(단) 너비만큼씩 오른쪽으로 이어지고,
 * 보이는 영역(viewport)이 한 쪽 또는 두 쪽만 잘라 보여 준다.
 * 쪽을 넘기면 띠를 움직임 없이 다음 화면 자리로 옮긴다. 틀은 그대로이고 글자만 바뀐 것으로 보인다 (Phase 29).
 */
export function PageStage({ reader }: { reader: Reader }) {
  const {
    stageRef,
    geometry,
    chapter,
    position,
    measureRef,
    layout,
    range,
    offset,
    canPrev,
    canNext,
    turn,
    viewSettings,
  } = reader
  const swipe = useSwipe({
    viewportWidth: geometry.viewportWidth,
    canPrev,
    canNext,
    onTurn: turn,
  })

  // 읽는 도중 책이 다시 적재되면 책 정보를 다시 받는 동안 이 에러가 남는다. 에러가 아니라 불러오는 중으로 보인다.
  const showError = chapter.isError && !(chapter.error instanceof BookVersionChangedError)

  return (
    <div
      ref={stageRef}
      {...swipe}
      // 가로 끌기는 리더가 받고, 확대는 브라우저에 남긴다. 글 선택은 리더 전체에서 막는다 (BookReaderPage).
      className="relative min-h-0 flex-1 touch-pan-y touch-pinch-zoom overflow-clip"
      data-chapter={position?.chapterNo}
      data-first-sentence={range?.first}
      data-last-sentence={range?.last}
      // 보기 설정 확정 수. 위치 알림 phase가 이 값이 바뀌면 다음 화면의 곡을 다시 받는다 (Phase 30).
      data-settings-commit={viewSettings.settingsCommit}
      style={{ '--reader-font-size': `${geometry.fontSize}px` } as CSSProperties}
    >
      {showError ? (
        // 에러 안내는 쪽 높이에 맞춘 본문 틀 밖, 무대 전체에서 스크롤되게 둔다. 쪽이 몇 줄뿐이어도 버튼에 닿는다 (Phase 19).
        <div className="absolute inset-0 overflow-y-auto px-4 py-6">
          <div className="mx-auto max-w-165">
            <ErrorState
              error={chapter.error}
              titles={{
                notFound: '이 장을 찾을 수 없습니다',
                failed: '이 장을 불러오지 못했습니다',
              }}
              onRetry={() => void chapter.refetch()}
              action={
                <Button asChild variant="link">
                  <Link to="/">책 목록으로</Link>
                </Button>
              }
            />
          </div>
        </div>
      ) : (
        // 쪽 위·아래 여백 사이에서 가운데 둔다. 아래 여백은 음악 알약 자리다 (Phase 39).
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ paddingTop: geometry.padTop, paddingBottom: geometry.padBottom }}
        >
          <div
            role="region"
            aria-label="본문"
            className="overflow-clip"
            style={{ width: geometry.viewportWidth, height: geometry.pageHeight }}
          >
            {chapter.data === undefined ? (
              <ChapterBodySkeleton />
            ) : (
              <div
                ref={measureRef}
                className={cn('text-(length:--reader-font-size)', !layout && 'invisible')}
                style={{ ...columnTrackStyle(geometry), transform: `translateX(${-offset}px)` }}
              >
                {/* 제목은 본문 글자 크기의 1.5배라 글자 크기 설정을 같이 따른다 */}
                <h2 className="mb-8 font-display text-[1.5em] leading-snug">
                  {chapter.data.title}
                </h2>
                <ChapterBody chapter={chapter.data} />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
