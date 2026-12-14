import {
  ChevronRight,
  LoaderCircle,
  Music,
  Pause,
  Play,
  ThumbsDown,
  ThumbsUp,
  Undo2,
} from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { spotifyLogoOnDark, spotifyLogoOnLight } from '@/shared/brand'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

import { useMusicDock } from '../model/use-music-dock'
import type { SceneMusic } from '../model/use-scene-music'

const MUSIC_LABEL = { playing: '음악 일시정지', paused: '음악 재생', blocked: '음악 켜기' } as const

/** 알약 안의 아이콘 버튼. 알약 모양에 맞춰 누르는 자리도 둥글게 둔다 (design-system 2.3 "원형이 필요한 곳") */
const ROUND = 'rounded-full'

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
 * 링크 이름에 출처(Spotify)가 들어 있어 로고 그림의 대체 글은 비운다. 곡 이름 바로 뒤에 붙고 줄어들지 않는다.
 */
function SpotifyLink({ trackId }: { trackId: string }) {
  return (
    <a
      href={`https://open.spotify.com/track/${trackId}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Spotify에서 열기 (새 탭)"
      title="Spotify에서 열기"
      className="flex h-10 shrink-0 items-center px-2"
    >
      <img src={spotifyLogoOnLight} alt="" className="block w-17.5 dark:hidden" />
      <img src={spotifyLogoOnDark} alt="" className="hidden w-17.5 dark:block" />
    </a>
  )
}

/**
 * 곡 이름·저작자 표기 (4.7절). 글자만큼 차지하고 알약이 화면보다 넓어지면 이름부터 자른다.
 * 지정 곡은 출처와 곡 링크를 뒤의 로고가 맡고, 여기는 "제목 · 아티스트"만 둔다 (D-69, Phase 34 E-17).
 * Spotify 기기를 준비하는 중이면 곡 이름 대신 로딩을 보인다 (Phase 37).
 */
function MusicCredit({ music }: { music: SceneMusic }) {
  const state = music.music
  const track =
    state.status === 'idle' || state.status === 'finished' ? null : state.candidate.track
  if (music.spotifyPending) {
    return (
      <p
        aria-hidden
        className="flex shrink-0 items-center gap-1 pl-4 text-xs text-muted-foreground"
      >
        <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" />
        Spotify 준비 중
      </p>
    )
  }
  if (!track) return null
  const text = spotifyTrackOf(music)
    ? [track.title, track.artist].filter(Boolean).join(' · ')
    : (track.attribution ?? track.title)
  return (
    <p className="min-w-0 truncate pl-4 text-xs text-muted-foreground md:max-w-80" title={text}>
      {text}
    </p>
  )
}

/** 곡이 바뀔 때만 문장이 바뀌어 한 번 읽힌다. 일시정지·막힘은 같은 곡이라 다시 읽지 않는다. 알약이 접혀 있어도 읽힌다 */
function nowPlayingText(music: SceneMusic) {
  if (music.spotifyPending) return 'Spotify를 준비하는 중입니다'
  const state = music.music
  if (state.status === 'idle' || state.status === 'finished') return ''
  const { track } = state.candidate
  const name = [track.title, track.artist].filter(Boolean).join(', ')
  return `지금 음악: ${name}${spotifyTrackOf(music) ? ', Spotify' : ''}`
}

/** 접힌 버튼의 아이콘: Spotify 준비 중은 로딩, 재생 중은 음악 색으로 천천히 깜빡임, 음악이 꺼져 있으면 점 */
function DockIcon({ music }: { music: SceneMusic }) {
  if (music.spotifyPending) {
    return <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
  }
  const status = music.music.status
  return (
    <span aria-hidden className="relative flex">
      <Music className={cn(status === 'playing' && 'text-music motion-safe:animate-pulse')} />
      {status === 'blocked' && (
        <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-brand" />
      )}
    </span>
  )
}

/**
 * 리더 오른쪽 아래에 뜨는 음악 알약 (Phase 39). 하단 막대(`footer`, `relative`) 바로 위에 붙는다.
 * - 접힘: 동그란 버튼 하나. 펼침: 왼쪽으로 늘어나 곡 이름·Spotify 로고·되돌리기·재생·좋아요·싫어요를 보인다.
 * - 펴고 접는 버튼은 늘 오른쪽 끝의 같은 요소라 누른 뒤에도 포커스가 남는다.
 * - 접혀 있는 동안 조작부는 `inert`라 키보드와 낭독기가 건너뛴다.
 * - 곡이 없거나 끝난 지정 곡이면 알약을 그리지 않는다. 알림 영역은 늘 둔다(새로 생기면 낭독기가 첫 문장을 놓친다).
 *
 * 반응 버튼 (Phase 38, BE API.md 4.8절)
 * - 좋아요: 누른 상태를 `aria-pressed`와 채운 따봉으로 보인다. 같은 곡이면 다른 장면에서도 눌린 채로 보인다.
 * - 싫어요: 누르면 다음 후보로 넘어간다. 예전에 싫어요한 곡이 다시 나오면 눌린 채로 보이고, 누르면 취소만 한다.
 * - 되돌리기: 싫어요 직후부터 다음 쪽 넘김 전까지 재생 버튼 왼쪽에 보인다. 지금 곡은 그대로 둔다.
 *   나타나고 사라져도 재생·좋아요·싫어요가 자리를 옮기지 않는다.
 */
export function MusicDock({ music }: { music: SceneMusic }) {
  const dock = useMusicDock()
  const panelId = useId()
  const dislikeRef = useRef<HTMLButtonElement>(null)
  // 되돌린 순간에만 문장을 넣어 한 번 읽힌다. 다음 싫어요에서 비워 두어야 다음 되돌리기도 다시 읽힌다.
  const [undone, setUndone] = useState(false)

  const state = music.music
  const sounding = state.status !== 'idle' && state.status !== 'finished'
  const visible = sounding || music.spotifyPending
  const spotifyId = spotifyTrackOf(music)
  const off = state.status === 'blocked' ? ' (음악 꺼짐)' : ''

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {nowPlayingText(music)}
      </p>
      <span aria-live="polite" className="sr-only">
        {undone ? '싫어요를 되돌렸습니다' : ''}
      </span>
      {visible && (
        <div className="absolute right-2 bottom-full mb-2 flex max-w-[calc(100%-1rem)] items-center rounded-full border bg-background md:right-6 md:max-w-[calc(100%-3rem)]">
          {/* 폭 0 → 내용 폭으로 늘어나는 전환. grid 열 크기(0fr → 1fr)로 auto 폭을 잇는다 */}
          <div
            id={panelId}
            inert={!dock.open}
            className={cn(
              'grid min-w-0 transition-[grid-template-columns] duration-200 ease-out motion-reduce:transition-none',
              dock.open ? 'grid-cols-[1fr]' : 'grid-cols-[0fr]',
            )}
          >
            <div className="flex min-w-0 items-center overflow-hidden">
              <MusicCredit music={music} />
              {spotifyId && <SpotifyLink trackId={spotifyId} />}
              {music.canUndoDislike && (
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(ROUND, 'shrink-0')}
                  aria-label="싫어요 되돌리기"
                  onClick={() => {
                    // 누른 버튼이 사라지므로 포커스를 싫어요 버튼으로 옮긴다.
                    dislikeRef.current?.focus()
                    setUndone(true)
                    music.undoDislike()
                  }}
                >
                  <Undo2 aria-hidden />
                </Button>
              )}
              {state.status !== 'idle' && state.status !== 'finished' && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(ROUND, 'shrink-0')}
                    aria-label={MUSIC_LABEL[state.status]}
                    onClick={state.status === 'blocked' ? music.enable : music.toggle}
                  >
                    {state.status === 'playing' ? <Pause aria-hidden /> : <Play aria-hidden />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(ROUND, 'shrink-0')}
                    aria-label="좋아요"
                    aria-pressed={music.liked}
                    onClick={music.like}
                  >
                    <ThumbsUp
                      aria-hidden
                      className={cn(music.liked && 'fill-current text-brand-ink')}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={cn(ROUND, 'shrink-0')}
                    aria-label={music.disliked ? '싫어요 취소' : '싫어요 (다음 곡)'}
                    aria-pressed={music.disliked}
                    ref={dislikeRef}
                    onClick={() => {
                      setUndone(false)
                      music.dislike()
                    }}
                  >
                    <ThumbsDown aria-hidden className={cn(music.disliked && 'fill-current')} />
                  </Button>
                </>
              )}
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className={cn(ROUND, 'shrink-0')}
            aria-expanded={dock.open}
            aria-controls={panelId}
            aria-label={`${dock.open ? '음악 조작 접기' : '음악 조작 펴기'}${off}`}
            onClick={dock.toggle}
          >
            {dock.open ? <ChevronRight aria-hidden /> : <DockIcon music={music} />}
          </Button>
        </div>
      )}
    </>
  )
}
