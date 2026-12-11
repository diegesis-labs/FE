import { useRef, useState } from 'react'

import { notifyPosition, type PositionResponse } from '@/entities/recommendation'
import { useSegmentAudio } from '@/shared/lib/audio'
import { useIsMounted } from '@/shared/lib/lifecycle'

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

    void response.then((result) => {
      if (!isMounted() || ticket !== arrivalRef.current) return
      arrivalPendingRef.current = false
      if (result) commit(applyResponse(musicRef.current, result, Math.random))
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

  /** 자동 재생이 막혔을 때 "음악 켜기". 클릭 처리기 안에서 바로 재생한다 */
  const enable = () => {
    audio.play()
    commit(resume(musicRef.current))
  }

  return {
    music,
    measured,
    arrive,
    settingsClosed: () => {
      // 도착 응답을 기다리는 중이면 그 응답을 적용한 뒤 다음 화면을 미리 받는다.
      if (!arrivalPendingRef.current) prefetchNext()
    },
    toggle,
    enable,
  }
}

export type SceneMusic = ReturnType<typeof useSceneMusic>
