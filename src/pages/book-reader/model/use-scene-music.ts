import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'

import { notifyPosition, type PositionResponse } from '@/entities/recommendation'
import { getSpotifyToken, refreshSpotifyToken, spotifyTokenQuery } from '@/entities/spotify'
import { useSegmentAudio } from '@/shared/lib/audio'
import { useIsMounted } from '@/shared/lib/lifecycle'
import { useSpotifyPlayer } from '@/shared/lib/spotify'

import type { PageRange } from '../lib/paginate'
import {
  applyResponse,
  audioExpired,
  blocked,
  canUsePrefetched,
  currentRecommendationId,
  IDLE,
  type MusicState,
  pause,
  resume,
  segmentEnded,
  segmentFailed,
  segmentTarget,
  spotifyTarget,
  withoutSpotify,
} from '../lib/scene-music'

/** 화면 하나: 챕터, 보이는 문장 범위, 다음 화면의 범위(챕터의 마지막 화면이면 null) */
export type SceneView = {
  chapterNo: number
  range: PageRange
  next: PageRange | null
}

/** 미리 받기 한 건. 응답이 오기 전에도 넘길 수 있어서 promise를 둔다. 실패하면 null로 끝난다 */
type PrefetchEntry = {
  chapterNo: number
  range: PageRange
  sentId: string | null
  promise: Promise<PositionResponse | null>
}

const sameRange = (a: PageRange, b: PageRange) => a.first === b.first && a.last === b.last

/**
 * 리더의 장면 음악 (Phase 33 A·B). 위치 알림은 아래 순간에만 보낸다. 상태가 바뀌었다고 저절로 보내지 않는다.
 * - `measured`: 쪽 표를 잰 순간. 챕터가 바뀌었으면 도착, 같으면 다음 화면만 다시 미리 받는다(설정 창이 열려 있으면 미룬다)
 * - `arrive`: 챕터 안에서 넘긴 순간. 미리 받은 응답을 쓸 수 있으면 쓰고, 아니면 도착한 화면으로 보낸다
 * - `settingsClosed`: 보기 설정 창이 닫힌 순간. 다음 화면을 다시 미리 받는다
 * - 오디오의 구간 끝·실패: 곡이 바뀌거나 없어졌으니 다음 화면을 다시 미리 받는다
 * - `toggle`로 다시 재생할 때 주소가 만료됐으면 지금 화면을 `null`로 보낸다
 *
 * 지정 곡(Phase 34)은 Spotify를 연결했고 이 리더에서 쓸 수 있을 때만 고른다. 연결 여부는 토큰 쿼리로 안다.
 * 우리 음원과 Spotify 재생기에는 각각 대상을 주는데, 한쪽이 있으면 다른 쪽은 null이라 둘이 함께 울리지 않는다.
 * 지정 곡이 끝나면(`finished`) 보낼 ID가 같아서 다시 미리 받지 않는다(D-73).
 *
 * 응답은 비동기로 오므로, 처리기와 응답 콜백이 같이 보는 값(재생 상태, 지금 화면, 미리 받은 것)은 ref에 둔다.
 * ref는 처리기와 콜백에서만 바꾸고 렌더 중에는 읽지 않는다. 화면은 `music`(state)을 그린다.
 */
export function useSceneMusic(bookId: string, settingsOpen: boolean) {
  const [music, setMusic] = useState<MusicState>(IDLE)
  const musicRef = useRef<MusicState>(IDLE)
  const viewRef = useRef<SceneView | null>(null)
  /** 마지막으로 도착한 챕터. 쪽 표를 잰 순간 이 값과 다르면 도착으로 본다 */
  const chapterRef = useRef<number | null>(null)
  const prefetchRef = useRef<PrefetchEntry | null>(null)
  /** 도착 요청의 번호. 늦게 온 앞 응답을 버린다 */
  const arrivalRef = useRef(0)
  const arrivalPendingRef = useRef(false)
  /** 리더를 떠난 뒤 온 응답은 버린다. 떠난 화면에서 곡을 바꾸거나 미리 받기를 보내지 않는다 */
  const isMounted = useIsMounted()

  const client = useQueryClient()
  const token = useQuery(spotifyTokenQuery())
  /** 연결했어도 이 리더에서 Spotify를 쓸 수 없게 됐다 (Premium 아님, SDK 미지원·실패, 인증 실패) */
  const [spotifyUnusable, setSpotifyUnusable] = useState(false)
  const spotifyUnusableRef = useRef(false)
  /**
   * 응답을 적용할 때 Spotify를 쓸 수 있는지. 처음 도착 응답이 토큰보다 먼저 와도 지정 곡을 놓치지 않게 토큰을 기다린다.
   * 받아 둔 값이 있으면(연결 안 함 null 포함) 다시 묻지 않는다. 확인하지 못하면(502 등) 쓸 수 없다고 본다.
   */
  const spotifyUsable = () =>
    client
      .ensureQueryData(spotifyTokenQuery())
      .then((value) => value !== null && !spotifyUnusableRef.current)
      .catch(() => false)

  const commit = (next: MusicState) => {
    musicRef.current = next
    setMusic(next)
  }

  const send = (chapterNo: number, range: PageRange, sentId: string | null) =>
    notifyPosition(bookId, {
      chapter_no: chapterNo,
      first_sentence_idx: range.first,
      last_sentence_idx: range.last,
      current_recommendation_id: sentId,
    }).catch(() => null) // 실패하면 곡 없이 읽기를 계속한다. 다음 순간에 다시 보낸다.

  /** 지금 화면의 다음 화면을 미리 받는다. 같은 범위·같은 ID로 받았거나 받는 중이면 보내지 않는다 */
  const prefetchNext = () => {
    const view = viewRef.current
    if (!view?.next) {
      prefetchRef.current = null
      return
    }
    const sentId = currentRecommendationId(musicRef.current)
    const current = prefetchRef.current
    if (
      current &&
      current.chapterNo === view.chapterNo &&
      sameRange(current.range, view.next) &&
      current.sentId === sentId
    ) {
      return
    }
    const entry: PrefetchEntry = {
      chapterNo: view.chapterNo,
      range: view.next,
      sentId,
      promise: send(view.chapterNo, view.next, sentId),
    }
    prefetchRef.current = entry
    void entry.promise.then((response) => {
      if (response === null && prefetchRef.current === entry) prefetchRef.current = null
    })
  }

  /** 화면에 도착했다. 응답을 적용한 뒤 그때의 다음 화면을 미리 받는다 */
  const arrive = (view: SceneView) => {
    viewRef.current = view
    chapterRef.current = view.chapterNo
    const ticket = ++arrivalRef.current
    arrivalPendingRef.current = true

    const sentId = currentRecommendationId(musicRef.current)
    const entry = prefetchRef.current
    const fresh = () => send(view.chapterNo, view.range, sentId)
    const response =
      entry &&
      entry.chapterNo === view.chapterNo &&
      sameRange(entry.range, view.range) &&
      entry.sentId === sentId
        ? entry.promise.then((prefetched) =>
            prefetched &&
            canUsePrefetched(
              { ...entry, response: prefetched },
              { chapterNo: view.chapterNo, range: view.range, currentId: sentId, now: Date.now() },
            )
              ? prefetched
              : fresh(),
          )
        : fresh()

    void Promise.all([response, spotifyUsable()]).then(([result, spotify]) => {
      if (!isMounted() || ticket !== arrivalRef.current) return
      arrivalPendingRef.current = false
      // 토큰을 확인한 뒤 응답이 오기 전에 쓸 수 없게 됐을 수 있어서(account_error 등) 적용하는 순간에 다시 본다.
      const usable = spotify && !spotifyUnusableRef.current
      if (result) commit(applyResponse(musicRef.current, result, Math.random, usable))
      prefetchNext()
    })
  }

  const measured = (view: SceneView) => {
    if (chapterRef.current !== view.chapterNo) {
      arrive(view)
      return
    }
    viewRef.current = view
    if (settingsOpen || arrivalPendingRef.current) return
    prefetchNext()
  }

  const audio = useSegmentAudio(segmentTarget(music), {
    onEnded: () => {
      commit(segmentEnded(musicRef.current))
      prefetchNext()
    },
    onError: () => {
      commit(segmentFailed(musicRef.current, Math.random))
      prefetchNext()
    },
    onBlocked: () => commit(blocked(musicRef.current)),
  })

  /** 지금 재생하려는 곡이 지정 곡인지. 우리 음원으로 넘어간 뒤 늦게 온 Spotify 이벤트는 버린다 */
  const onSpotify = () => spotifyTarget(musicRef.current) !== null

  const spotify = useSpotifyPlayer({
    enabled: token.data != null && !spotifyUnusable,
    // 책을 누를 때 만들어 둔 기기를 이어받는다 (Phase 37).
    prepared: true,
    target: spotifyTarget(music),
    getToken: () => getSpotifyToken(client).then((value) => value?.access_token ?? null),
    refreshToken: () => refreshSpotifyToken(client).then((value) => value?.access_token ?? null),
    // 끝난 지정 곡은 ID를 그대로 보내므로 다시 미리 받지 않는다.
    onEnded: () => {
      if (onSpotify()) commit(segmentEnded(musicRef.current))
    },
    onUnavailable: () => {
      if (!onSpotify()) return
      commit(segmentFailed(musicRef.current, Math.random))
      prefetchNext()
    },
    onBlocked: () => {
      if (onSpotify()) commit(blocked(musicRef.current))
    },
    onUnusable: () => {
      spotifyUnusableRef.current = true
      setSpotifyUnusable(true)
      const before = currentRecommendationId(musicRef.current)
      commit(withoutSpotify(musicRef.current, Math.random))
      if (currentRecommendationId(musicRef.current) !== before) prefetchNext()
    },
  })

  /** 재생/일시정지 버튼 */
  const toggle = () => {
    const state = musicRef.current
    if (state.status === 'playing') {
      commit(pause(state))
      return
    }
    if (state.status === 'idle') return
    // 4.7절: 만료된 주소는 다시 쓰지 않는다. 지금 화면을 곡 없음(null)으로 알려 새 후보를 받는다.
    if (audioExpired(state, Date.now()) && viewRef.current) {
      commit(IDLE)
      arrive(viewRef.current)
      return
    }
    commit(resume(state))
  }

  /** 자동 재생이 막혔을 때 "음악 켜기". 클릭 처리기 안에서 바로 재생한다 (Spotify는 재생기를 먼저 깨운다) */
  const enable = () => {
    if (onSpotify()) spotify.activate()
    else audio.play()
    commit(resume(musicRef.current))
  }

  return {
    music,
    /** 지정 곡을 틀려는데 Spotify 기기를 준비하거나 재생 요청을 보내는 중이다. 곡 줄이 로딩을 보인다 (Phase 37) */
    spotifyPending: spotify.pending,
    measured,
    arrive,
    settingsClosed: () => {
      // 도착 응답을 기다리는 중이면 그 응답을 적용한 뒤 다음 화면을 미리 받는다.
      if (!arrivalPendingRef.current) prefetchNext()
    },
    toggle,
    enable,
    /**
     * 사용자 조작(쪽 넘김, 목차) 처리기 안에서 부른다. 뒤이은 재생을 브라우저가 막지 않게
     * Spotify 재생기와 우리 오디오(크로스페이드에 쓰는 Web Audio, Phase 35)를 깨운다
     */
    activate: () => {
      audio.unlock()
      spotify.activate()
    },
  }
}

export type SceneMusic = ReturnType<typeof useSceneMusic>
