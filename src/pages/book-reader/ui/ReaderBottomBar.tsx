import { ChevronLeft, ChevronRight, LoaderCircle, Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { spotifyLogoOnDark, spotifyLogoOnLight } from '@/shared/brand'
import { cn } from '@/shared/lib/utils'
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

/** 재생 중인(일시정지·막힘 포함) 지정 곡의 Spotify 곡 ID. 우리 음원이거나 곡이 없거나 끝났으면 null */
function spotifyTrackOf(music: SceneMusic) {
  const state = music.music
  if (state.status === 'idle' || state.status === 'finished') return null
  return state.candidate.selection_reason === 'designated'
    ? state.candidate.track.spotify_track_id
    : null
}

/**
 * Spotify 전체 로고이자 그 곡으로 가는 링크 (Phase 34 E-17, D-69, Spotify 디자인 가이드).
 * 가이드의 최소 폭 70px, 색은 바꾸지 않고 다크 테마는 흰 로고·라이트 테마는 검은 로고를 쓴다.
 * 링크 이름에 출처(Spotify)가 들어 있어 로고 그림의 대체 글은 비운다. 누르는 자리는 막대 높이의 40px이다.
 */
function SpotifyLink({ trackId }: { trackId: string }) {
  return (
    <a
      href={`https://open.spotify.com/track/${trackId}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Spotify에서 열기 (새 탭)"
      title="Spotify에서 열기"
      className="flex h-10 items-center px-2.5"
    >
      <img src={spotifyLogoOnLight} alt="" className="block w-17.5 dark:hidden" />
      <img src={spotifyLogoOnDark} alt="" className="hidden w-17.5 dark:block" />
    </a>
  )
}

/**
 * 곡 버튼 (Phase 33 D). 가운데 글(쪽수·저작자 표기) 바로 왼쪽의 40px 아이콘 버튼이다. 곡이 없으면 같은 폭의 빈 자리만 둔다.
 * 막힘·재생·일시정지가 같은 버튼 하나라, 상태가 바뀌어도 누른 버튼의 포커스가 남는다.
 */
function MusicButton({ music }: { music: SceneMusic }) {
  const state = music.music
  if (state.status === 'idle' || state.status === 'finished') return null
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
  // 지정 곡은 출처와 곡 링크를 곡 줄 오른쪽 로고가 맡고, 여기는 "제목 · 아티스트"만 둔다 (D-69, Phase 34 E-17).
  const spotifyId = spotifyTrackOf(music)
  const credit = track ? (track.attribution ?? track.title) : ''
  // 곡이 바뀔 때만 문장이 바뀌어 한 번 읽힌다. 일시정지·막힘은 같은 곡이라 다시 읽지 않는다.
  // 지정 곡을 틀려는데 Spotify 기기를 준비하는 중이면 곡 이름 대신 로딩을 보인다 (Phase 37).
  const pending = music.spotifyPending
  const nowPlaying = pending
    ? 'Spotify를 준비하는 중입니다'
    : track
      ? `지금 음악: ${[track.title, track.artist].filter(Boolean).join(', ')}${spotifyId ? ', Spotify' : ''}`
      : ''

  return (
    <div className="h-4 w-full min-w-0">
      <p aria-live="polite" className="sr-only">
        {nowPlaying}
      </p>
      {pending && (
        <p
          aria-hidden
          className="flex items-center justify-center gap-1 text-xs text-muted-foreground"
        >
          <LoaderCircle className="size-3 shrink-0 motion-safe:animate-spin" />
          Spotify 준비 중
        </p>
      )}
      {!pending && track && spotifyId && (
        <p className="truncate text-xs text-muted-foreground" title={name}>
          {name}
        </p>
      )}
      {!pending && track && !spotifyId && (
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

  // 곡 버튼 자리와 같은 폭의 오른쪽 자리. 쪽수가 막대 가운데에 온다. 지정 곡 동안은 오른쪽을 로고(70px)와
  // 그 둘레 여백(가이드의 보호 영역)만큼 넓힌다. 좁은 화면에서는 곡 이름 자리를 남기려고 왼쪽은 넓히지 않는다.
  const spotifyId = spotifyTrackOf(reader.music)
  const leftSlot = spotifyId ? 'w-10 md:w-22.5' : 'w-10'
  const rightSlot = spotifyId ? 'w-22.5' : 'w-10'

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
        <div className={cn('flex h-10 shrink-0 justify-end', leftSlot)}>
          <MusicButton music={reader.music} />
        </div>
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
        <div className={cn('flex h-10 shrink-0 items-center justify-center', rightSlot)}>
          {spotifyId && <SpotifyLink trackId={spotifyId} />}
        </div>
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
