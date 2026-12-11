import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { Button } from '@/shared/ui/button'

import type { Reader } from '../model/use-reader'
import type { SceneMusic } from '../model/use-scene-music'

/** 쪽수: 한 쪽 "3", 두 쪽 "3–4" (마지막 펼침에 쪽이 하나뿐이면 한 숫자) */
function pageLabel(firstPage: number, perView: number, pageCount: number) {
  const first = firstPage + 1
  const last = Math.min(firstPage + perView, pageCount)
  return last > first ? `${first}–${last}` : `${first}`
}

/**
 * 쪽 알림에 챕터 제목을 붙일 쪽. 챕터가 바뀐 뒤 처음 보인 쪽에만 붙인다.
 * 렌더 중에 지난 값과 비교해 상태를 고친다 (React의 이전 값 저장 방식).
 */
function useChapterIntro(chapterNo: number | undefined, pageKey: string | null) {
  const [intro, setIntro] = useState<{ chapterNo?: number; pageKey: string | null }>({
    chapterNo,
    pageKey,
  })
  if (pageKey !== null && chapterNo !== intro.chapterNo) {
    setIntro({ chapterNo, pageKey })
  }
  return pageKey !== null && intro.chapterNo === chapterNo && intro.pageKey === pageKey
}

/**
 * 쪽수 아래의 곡 한 줄 (Phase 33 D). 재생/일시정지와 저작자 표기(4.7절), 자동 재생이 막히면 `음악 켜기`.
 * 줄의 높이(24px)는 곡이 없어도 늘 비워 둔다. 하단 막대 높이가 바뀌면 본문 쪽이 다시 나뉘기 때문이다.
 * 그래서 이 줄의 아이콘 버튼만 40px이 아니라 24px이다 (하단 막대 56px 안에 쪽수·곡·마지막 쪽 안내가 들어가야 한다).
 */
function MusicLine({ music }: { music: SceneMusic }) {
  const state = music.music
  const track = state.status === 'idle' ? null : state.candidate.track
  const credit = track ? (track.attribution ?? track.title) : ''
  // 곡이 바뀔 때만 문장이 바뀌어 한 번 읽힌다. 일시정지·막힘은 같은 곡이라 다시 읽지 않는다.
  const nowPlaying = track
    ? `지금 음악: ${[track.title, track.artist].filter(Boolean).join(', ')}`
    : ''

  return (
    <div className="flex h-6 w-full min-w-0 items-center justify-center gap-1">
      <p aria-live="polite" className="sr-only">
        {nowPlaying}
      </p>
      {/* 막힘·재생·일시정지가 같은 버튼 하나다. 상태가 바뀌어도 요소가 그대로라 누른 버튼의 포커스가 남는다. */}
      {state.status !== 'idle' && (
        <Button
          variant={state.status === 'blocked' ? 'link' : 'ghost'}
          size={state.status === 'blocked' ? 'default' : 'icon'}
          className={state.status === 'blocked' ? 'h-6 shrink-0 px-1 text-xs' : 'size-6 shrink-0'}
          aria-label={
            state.status === 'playing'
              ? '음악 일시정지'
              : state.status === 'paused'
                ? '음악 재생'
                : undefined
          }
          onClick={state.status === 'blocked' ? music.enable : music.toggle}
        >
          {state.status === 'blocked' && '음악 켜기'}
          {state.status === 'playing' && <Pause aria-hidden className="size-4" />}
          {state.status === 'paused' && <Play aria-hidden className="size-4" />}
        </Button>
      )}
      {track && (
        <p className="min-w-0 truncate text-xs text-muted-foreground" title={credit}>
          {credit}
        </p>
      )}
    </div>
  )
}

export function ReaderBottomBar({ reader }: { reader: Reader }) {
  const { book, position, layout, page, geometry, canPrev, canNext, atBookEnd, turn } = reader
  const label = layout ? pageLabel(page, geometry.pagesPerView, layout.pageCount) : null
  const chapterNo = position?.chapterNo
  const showTitle = useChapterIntro(chapterNo, label ? `${chapterNo}:${page}` : null)
  const chapterTitle = book.chapters.find((c) => c.chapter_no === chapterNo)?.title

  // 알림 영역은 늘 두고 문장만 바꾼다. 영역이 새로 생기면 낭독기가 첫 문장을 놓친다.
  const announcement =
    label && layout
      ? [
          showTitle ? chapterTitle : undefined,
          `${layout.pageCount}쪽 중 ${label}쪽`,
          atBookEnd ? '마지막 쪽입니다' : undefined,
        ]
          .filter(Boolean)
          .join(', ')
      : ''

  // 끝에 닿은 버튼은 `aria-disabled`로 둔다. `disabled`면 누르던 버튼이 포커스를 잃는다 (Phase 20).
  return (
    <footer className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-t px-2 md:px-6">
      <Button
        variant="ghost"
        size="icon"
        aria-label="이전 쪽"
        aria-disabled={!canPrev}
        onClick={() => {
          if (canPrev) turn(-1)
        }}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <div className="flex min-w-0 flex-1 flex-col items-center text-center">
        <p aria-live="polite" className="font-typewriter text-xs text-muted-foreground">
          {label && layout && (
            <span aria-hidden>
              {label} / {layout.pageCount}
            </span>
          )}
          <span className="sr-only">{announcement}</span>
        </p>
        <MusicLine music={reader.music} />
        {atBookEnd && (
          <p className="text-xs">
            마지막 쪽입니다 ·{' '}
            <Link to="/" className="underline underline-offset-2">
              책 목록으로
            </Link>
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="다음 쪽"
        aria-disabled={!canNext}
        onClick={() => {
          if (canNext) turn(1)
        }}
      >
        <ChevronRight aria-hidden />
      </Button>
    </footer>
  )
}
