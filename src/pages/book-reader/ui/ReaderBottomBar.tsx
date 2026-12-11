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

const MUSIC_LABEL = { playing: '음악 일시정지', paused: '음악 재생', blocked: '음악 켜기' } as const

/**
 * 곡 버튼 (Phase 33 D). 가운데 글(쪽수·저작자 표기) 바로 왼쪽의 40px 아이콘 버튼이다. 곡이 없으면 같은 폭의 빈 자리만 둔다.
 * 막힘·재생·일시정지가 같은 버튼 하나라, 상태가 바뀌어도 누른 버튼의 포커스가 남는다.
 */
function MusicButton({ music }: { music: SceneMusic }) {
  const state = music.music
  if (state.status === 'idle' || state.status === 'finished')
    return <div aria-hidden className="size-10 shrink-0" />
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={MUSIC_LABEL[state.status]}
      onClick={state.status === 'blocked' ? music.enable : music.toggle}
    >
      {state.status === 'playing' ? <Pause aria-hidden /> : <Play aria-hidden />}
    </Button>
  )
}

/**
 * 쪽수 아래의 저작자 표기 한 줄 (4.7절). 줄의 높이(16px)는 곡이 없어도 늘 비워 둔다.
 * 하단 막대 높이가 바뀌면 본문 쪽이 다시 나뉘기 때문이다.
 */
function MusicCredit({ music }: { music: SceneMusic }) {
  const state = music.music
  // 끝난 지정 곡(finished)은 소리가 없으므로 곡이 없는 것처럼 비운다 (Phase 34 E-18).
  const candidate = state.status === 'idle' || state.status === 'finished' ? null : state.candidate
  const track = candidate?.track ?? null
  const name = track ? [track.title, track.artist].filter(Boolean).join(' · ') : ''
  // 지정 곡은 Spotify가 재생한다. 출처와 그 곡의 Spotify 주소를 보인다 (D-69, Phase 34 E-17).
  const spotifyId =
    candidate?.selection_reason === 'designated' ? candidate.track.spotify_track_id : null
  const credit = track ? (track.attribution ?? track.title) : ''
  // 곡이 바뀔 때만 문장이 바뀌어 한 번 읽힌다. 일시정지·막힘은 같은 곡이라 다시 읽지 않는다.
  const nowPlaying = track
    ? `지금 음악: ${[track.title, track.artist].filter(Boolean).join(', ')}${spotifyId ? ', Spotify' : ''}`
    : ''

  return (
    <div className="h-4 w-full min-w-0">
      <p aria-live="polite" className="sr-only">
        {nowPlaying}
      </p>
      {track && spotifyId && (
        <p className="flex min-w-0 items-center justify-center gap-1 text-xs text-muted-foreground">
          <span className="truncate" title={name}>
            {name}
          </span>
          <span className="shrink-0">· Spotify ·</span>
          <a
            href={`https://open.spotify.com/track/${spotifyId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-foreground underline underline-offset-2"
          >
            Spotify에서 열기<span className="sr-only"> (새 탭)</span>
          </a>
        </p>
      )}
      {track && !spotifyId && (
        <p className="truncate text-xs text-muted-foreground" title={credit}>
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
      {/* 곡 버튼, 가운데 글, 같은 폭의 빈 자리. 버튼이 저작자 표기 옆에 붙고 쪽수는 늘 막대 가운데에 온다. */}
      <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
        <MusicButton music={reader.music} />
        <div className="flex min-w-0 flex-col items-center text-center">
          <p aria-live="polite" className="font-typewriter text-xs text-muted-foreground">
            {label && layout && (
              <span aria-hidden>
                {label} / {layout.pageCount}
              </span>
            )}
            <span className="sr-only">{announcement}</span>
          </p>
          <MusicCredit music={reader.music} />
          {atBookEnd && (
            <p className="text-xs">
              마지막 쪽입니다 ·{' '}
              <Link to="/" className="underline underline-offset-2">
                책 목록으로
              </Link>
            </p>
          )}
        </div>
        <div aria-hidden className="size-10 shrink-0" />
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
